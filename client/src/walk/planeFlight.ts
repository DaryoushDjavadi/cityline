import { stickSize } from "../ui/stickLook.ts";
import * as THREE from "three";
import {
  CELL_SIZE,
  PARK_HALF_WORLD,
  WALK_EYE,
  cellCoords,
  cityBlocked,
  cityGroundY,
  cityStart,
  cityStreetStart,
  isBigAirport,
  type CityState,
} from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl, type Part } from "../render/models.ts";
import { playSfx, setAudioMode, updatePlaneAudio } from "../audio/sfx.ts";
import { createParachuteRig, type ParachuteRigHandle } from "./parachuteRig.ts";

export type PlaneKind = "sport" | "biplane" | "jet";
export type PlaneCamMode = "third" | "first";
export type PlaneRealm = "city" | "park";
export type PlanePhase = "idle" | "takeoff" | "flying" | "freefall" | "parachute";

export interface PlaneSpec {
  kind: PlaneKind;
  name: string;
  badge: string;
  tagline: string;
  minSpeed: number;
  cruiseSpeed: number;
  maxSpeed: number;
  turnRate: number;
  climbRate: number;
  jet: boolean;
  primary: number;
  secondary: number;
  accent: number;
  swatch: string;
}

export const PLANE_SPECS: Record<PlaneKind, PlaneSpec> = {
  sport: {
    kind: "sport",
    name: "Sportflieger",
    badge: "Wendig",
    tagline: "Gelb-weißer Hochdecker für entspannte Rundflüge.",
    minSpeed: 16,
    cruiseSpeed: 28,
    maxSpeed: 38,
    turnRate: 1.55,
    climbRate: 13,
    jet: false,
    primary: 0xf0be32,
    secondary: 0xf7f2e4,
    accent: 0x264434,
    swatch: "#f0be32",
  },
  biplane: {
    kind: "biplane",
    name: "Doppeldecker",
    badge: "Klassik",
    tagline: "Rot-cremefarbener Doppeldecker mit engem Wendekreis.",
    minSpeed: 14,
    cruiseSpeed: 24,
    maxSpeed: 33,
    turnRate: 1.85,
    climbRate: 12,
    jet: false,
    primary: 0xc93b2b,
    secondary: 0xf5ebd2,
    accent: 0x6b4523,
    swatch: "#c93b2b",
  },
  jet: {
    kind: "jet",
    name: "Küsten-Jet",
    badge: "Schnell",
    tagline: "Blau-weißer Sportjet für flotte Küsten- & Parkflüge.",
    minSpeed: 22,
    cruiseSpeed: 38,
    maxSpeed: 54,
    turnRate: 1.32,
    climbRate: 17,
    jet: true,
    primary: 0x2b7cb8,
    secondary: 0xf3f7fb,
    accent: 0xe68826,
    swatch: "#2b7cb8",
  },
};

export interface PlaneFlightHost {
  canvas(realm: PlaneRealm): HTMLCanvasElement | null;
  pose(realm: PlaneRealm, x: number, y: number, z: number, yaw: number, pitch: number, fovOverride?: number, roll?: number): void;
  onLandWalk(realm: PlaneRealm, x: number, z: number, yaw: number): void;
  onExitToOrbit(realm: PlaneRealm): void;
  onFlyToPark(kind: PlaneKind, camMode: PlaneCamMode, throttle: number, speed: number, roll: number, pitch: number): void;
  onFlyToCity(kind: PlaneKind, camMode: PlaneCamMode, throttle: number, speed: number, roll: number, pitch: number): void;
  getAspect(realm: PlaneRealm): number;
  flash(text: string): void;
}

const STICK_R = 44;
const CITY_WATER_Y = -0.18;
const PARK_WATER_Y = -0.26;
/** Well above the highest summit (118 m). */
const MAX_ALT = 300;
const MIN_CLEARANCE = 7.5;

const SVG_CAM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="12.5" r="3"/></svg>';
const SVG_CHUTE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 16 0z"/><path d="M4 12l8 9 8-9"/><path d="M12 4v17"/></svg>';
const SVG_EXIT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';
const SVG_ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const SVG_PLUS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const SVG_MINUS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14"/></svg>';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

interface ExteriorRig {
  root: THREE.Group;
  propeller: THREE.Group | null;
  dispose: () => void;
}

/** Build a crisp 3D Cityline airplane (nose faces -Z). */
export function buildPlaneExterior(kind: PlaneKind): ExteriorRig {
  const spec = PLANE_SPECS[kind];
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.14 });
  const canopy = 0x264b64;
  const dark = 0x283036;
  const tire = 0x22252a;

  const parts: Part[] = [];
  const along = { rx: Math.PI * 0.5 };
  // Rumpfstück längs der Flugachse: Radius vorn (-Z) und hinten (+Z), Nase zeigt nach -Z.
  const hull = (y: number, z: number, front: number, back: number, length: number, color: number): Part => ({
    shape: "cyl", x: 0, y, z, sx: back, sy: length, sz: front, color, rx: Math.PI * 0.5,
  });
  const steel = 0xc7ced4;
  const wheel = (x: number, y: number, z: number, r: number): Part[] => [
    cyl(x, y, z, r, 0.18, tire, { rz: Math.PI * 0.5 }),
    cyl(x, y, z, r * 0.5, 0.2, steel, { rz: Math.PI * 0.5 }),
  ];
  // Tragfläche mit farbigen Randbögen und abgesetzten Querrudern.
  const wing = (y: number, z: number, span: number, chord: number, color: number, tipColor: number): Part[] => [
    box(0, y, z, span, 0.11, chord, color),
    box(0, y + 0.03, z - chord * 0.46, span - 0.1, 0.09, 0.14, tipColor),
    box(-span / 2 - 0.14, y, z, 0.3, 0.1, chord * 0.82, tipColor),
    box(span / 2 + 0.14, y, z, 0.3, 0.1, chord * 0.82, tipColor),
    box(-span * 0.32, y, z + chord * 0.54, span * 0.3, 0.07, 0.18, steel),
    box(span * 0.32, y, z + chord * 0.54, span * 0.3, 0.07, 0.18, steel),
  ];
  const tail = (z: number, color: number, stripe: number): Part[] => [
    box(0, 0.3, z, 2.6, 0.09, 0.56, color),
    box(0, 0.3, z + 0.34, 2.4, 0.07, 0.14, stripe),
    box(0, 0.68, z + 0.02, 0.1, 0.7, 0.68, color),
    box(0, 1.14, z + 0.18, 0.1, 0.34, 0.42, color),
    box(0, 0.86, z + 0.04, 0.12, 0.18, 0.7, stripe),
    { shape: "sphere", x: 0, y: 1.34, z: z + 0.2, sx: 0.07, sy: 0.07, sz: 0.07, color: 0xff453a },
  ];
  if (kind === "sport") {
    parts.push(
      hull(0.06, -1.86, 0.36, 0.5, 0.72, spec.primary),
      hull(0.08, -0.55, 0.5, 0.54, 1.9, spec.secondary),
      hull(0.14, 1.65, 0.54, 0.16, 2.5, spec.secondary),
      box(0, 0.02, -0.4, 1.09, 0.13, 2.3, spec.accent),
      box(0, -0.1, -0.4, 1.085, 0.08, 2.3, spec.primary),
      // Kabine mit Glas und Streben
      box(0, 0.54, -0.5, 0.86, 0.5, 1.12, canopy),
      box(0, 0.48, -1.12, 0.8, 0.34, 0.2, canopy, { rx: -0.55 }),
      box(0, 0.54, -0.5, 0.9, 0.52, 0.07, spec.secondary),
      ...wing(0.93, -0.45, 7.2, 1.2, spec.primary, spec.secondary),
      cyl(-1.35, 0.42, -0.5, 0.04, 1.62, steel, { rz: -0.98 }),
      cyl(1.35, 0.42, -0.5, 0.04, 1.62, steel, { rz: 0.98 }),
      ...tail(2.62, spec.primary, spec.secondary),
      // Fahrwerk mit Radverkleidungen
      cyl(-0.52, -0.46, -0.75, 0.045, 0.64, steel, { rz: -0.42 }),
      cyl(0.52, -0.46, -0.75, 0.045, 0.64, steel, { rz: 0.42 }),
      ...wheel(-0.68, -0.76, -0.75, 0.22),
      ...wheel(0.68, -0.76, -0.75, 0.22),
      box(-0.68, -0.62, -0.75, 0.22, 0.16, 0.5, spec.primary),
      box(0.68, -0.62, -0.75, 0.22, 0.16, 0.5, spec.primary),
      ...wheel(0, -0.3, 2.62, 0.11),
    );
  } else if (kind === "biplane") {
    parts.push(
      hull(0.06, -1.84, 0.5, 0.52, 0.7, spec.secondary),
      hull(0.08, -0.45, 0.52, 0.5, 2.1, spec.primary),
      hull(0.12, 1.75, 0.5, 0.15, 2.3, spec.primary),
      box(0, 0.08, -0.4, 1.07, 0.12, 2.1, spec.secondary),
      // Offenes Cockpit mit Kopfstütze und kleiner Scheibe
      cyl(0, 0.58, 0.18, 0.3, 0.1, dark),
      { shape: "sphere", x: 0, y: 0.66, z: 0.56, sx: 0.2, sy: 0.18, sz: 0.34, color: spec.accent },
      box(0, 0.7, -0.24, 0.56, 0.26, 0.06, canopy, { rx: -0.35 }),
      ...wing(-0.18, -0.45, 6.5, 1.08, spec.secondary, spec.primary),
      ...wing(1.06, -0.62, 6.9, 1.14, spec.primary, spec.secondary),
      cyl(-2.35, 0.44, -0.52, 0.045, 1.22, spec.accent),
      cyl(2.35, 0.44, -0.52, 0.045, 1.22, spec.accent),
      cyl(-2.35, 0.44, -0.52, 0.022, 1.55, steel, { rz: 0.66 }),
      cyl(2.35, 0.44, -0.52, 0.022, 1.55, steel, { rz: -0.66 }),
      cyl(-0.4, 0.74, -0.6, 0.04, 0.66, spec.accent),
      cyl(0.4, 0.74, -0.6, 0.04, 0.66, spec.accent),
      ...tail(2.66, spec.secondary, spec.primary),
      cyl(-0.56, -0.52, -0.72, 0.045, 0.66, spec.accent, { rz: -0.28 }),
      cyl(0.56, -0.52, -0.72, 0.045, 0.66, spec.accent, { rz: 0.28 }),
      cyl(0, -0.78, -0.72, 0.035, 1.44, dark, { rz: Math.PI * 0.5 }),
      ...wheel(-0.74, -0.78, -0.72, 0.28),
      ...wheel(0.74, -0.78, -0.72, 0.28),
      ...wheel(0, -0.3, 2.66, 0.12),
    );
  } else {
    parts.push(
      hull(0.06, -2.86, 0.06, 0.34, 0.9, spec.accent),
      hull(0.07, -1.9, 0.34, 0.52, 1.02, spec.primary),
      hull(0.08, 0.05, 0.52, 0.5, 2.9, spec.secondary),
      hull(0.12, 2.25, 0.5, 0.34, 1.5, spec.primary),
      box(0, 0.04, 0.05, 1.05, 0.11, 2.8, spec.accent),
      { shape: "sphere", x: 0, y: 0.48, z: -0.98, sx: 0.36, sy: 0.32, sz: 0.92, color: canopy },
      box(-1.95, 0.0, 0.25, 3.3, 0.11, 1.2, spec.primary, { ry: -0.3 }),
      box(1.95, 0.0, 0.25, 3.3, 0.11, 1.2, spec.primary, { ry: 0.3 }),
      box(-3.55, 0.3, 0.76, 0.09, 0.55, 0.52, spec.accent, { rz: 0.18 }),
      box(3.55, 0.3, 0.76, 0.09, 0.55, 0.52, spec.accent, { rz: -0.18 }),
      // Triebwerke seitlich am Rumpf
      ...[-0.76, 0.76].flatMap((x): Part[] => [
        cyl(x, 0.02, 0.2, 0.27, 1.5, spec.secondary, along),
        cyl(x, 0.02, -0.57, 0.29, 0.14, steel, along),
        cyl(x, 0.02, -0.64, 0.2, 0.05, dark, along),
        cyl(x, 0.02, 1.0, 0.19, 0.16, dark, along),
      ]),
      box(0, 0.22, 2.72, 2.8, 0.09, 0.66, spec.secondary),
      box(-0.55, 0.85, 2.65, 0.1, 1.12, 0.8, spec.primary, { rz: 0.14 }),
      box(0.55, 0.85, 2.65, 0.1, 1.12, 0.8, spec.primary, { rz: -0.14 }),
      box(-0.61, 1.22, 2.7, 0.12, 0.2, 0.82, spec.accent, { rz: 0.14 }),
      box(0.61, 1.22, 2.7, 0.12, 0.2, 0.82, spec.accent, { rz: -0.14 }),
      cyl(0, 0.1, 3.04, 0.32, 0.28, dark, along),
    );
  }

  const bodyGeo = compose(parts);
  const bodyMesh = new THREE.Mesh(bodyGeo, mat);
  bodyMesh.castShadow = true;
  root.add(bodyMesh);

  const navGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff453a });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x38e06c });
  const leftX = kind === "jet" ? -3.65 : kind === "biplane" ? -3.62 : -3.78;
  const navY = kind === "sport" ? 0.94 : kind === "biplane" ? 1.05 : 0.12;
  const navZ = kind === "jet" ? 0.55 : -0.48;
  const portLight = new THREE.Mesh(navGeo, redMat);
  portLight.position.set(leftX, navY, navZ);
  const stbdLight = new THREE.Mesh(navGeo, greenMat);
  stbdLight.position.set(-leftX, navY, navZ);
  root.add(portLight, stbdLight);

  const extraGeos: THREE.BufferGeometry[] = [bodyGeo, navGeo];
  const extraMats: THREE.Material[] = [mat, redMat, greenMat];

  let propeller: THREE.Group | null = null;
  if (!spec.jet) {
    propeller = new THREE.Group();
    propeller.position.set(0, 0.08, kind === "sport" ? -2.32 : -2.24);
    const propGeo = compose([
      cyl(0, 0, 0, 0.16, 0.26, spec.accent, { rx: Math.PI * 0.5 }),
      box(0, 0, -0.05, 1.72, 0.14, 0.05, 0x2b2926),
      box(0, 0, -0.05, 0.14, 1.72, 0.05, 0x2b2926),
    ]);
    const propMesh = new THREE.Mesh(propGeo, mat);
    const discGeo = new THREE.CircleGeometry(0.82, 16);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xeae5d6,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.position.z = -0.06;
    propeller.add(propMesh, discMesh);
    root.add(propeller);
    extraGeos.push(propGeo, discGeo);
    extraMats.push(discMat);
  } else {
    const glowGeo = new THREE.CircleGeometry(0.24, 12);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffa63d, side: THREE.DoubleSide });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.set(0, 0.1, 3.19);
    root.add(glow);
    extraGeos.push(glowGeo);
    extraMats.push(glowMat);
  }

  return {
    root,
    propeller,
    dispose: () => {
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
    },
  };
}

interface CockpitRig {
  root: THREE.Group;
  propDisc: THREE.Mesh | null;
  dispose: () => void;
}

/** Build First-Person cockpit interior (camera eye sits at 0, 0, 0 looking along -Z). */
function buildPlaneCockpit(kind: PlaneKind): CockpitRig {
  const spec = PLANE_SPECS[kind];
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.16 });
  const dash = 0x232d27;
  const trim = 0xc9a356;
  const strut = 0x2a332e;

  const parts: Part[] = [
    box(0, -0.44, -0.78, 1.38, 0.34, 0.36, dash),
    box(0, -0.26, -0.76, 1.44, 0.05, 0.42, trim),
    cyl(-0.34, -0.37, -0.59, 0.095, 0.04, trim, { rx: Math.PI * 0.5 }),
    cyl(0, -0.36, -0.59, 0.11, 0.04, trim, { rx: Math.PI * 0.5 }),
    cyl(0.34, -0.37, -0.59, 0.095, 0.04, trim, { rx: Math.PI * 0.5 }),
    box(-0.72, -0.36, -0.32, 0.09, 0.32, 1.08, spec.primary),
    box(0.72, -0.36, -0.32, 0.09, 0.32, 1.08, spec.primary),
    cyl(-0.68, 0.12, -0.68, 0.028, 0.88, strut, { rx: 0.32, rz: -0.14 }),
    cyl(0.68, 0.12, -0.68, 0.028, 0.88, strut, { rx: 0.32, rz: 0.14 }),
    box(0, 0.52, -0.52, 1.24, 0.045, 0.055, strut),
    box(0, -0.38, -1.62, 0.78, 0.38, 1.36, spec.primary),
    box(0, -0.18, -1.62, 0.24, 0.06, 1.34, spec.secondary),
  ];

  if (kind === "biplane") {
    parts.push(
      box(0, 0.58, -0.95, 4.6, 0.08, 0.58, spec.primary),
      cyl(-1.45, 0.12, -0.95, 0.03, 0.92, spec.accent),
      cyl(1.45, 0.12, -0.95, 0.03, 0.92, spec.accent),
    );
  } else if (kind === "sport") {
    parts.push(box(0, 0.56, -0.56, 4.8, 0.08, 0.62, spec.primary));
  }

  const geo = compose(parts);
  const mesh = new THREE.Mesh(geo, mat);
  root.add(mesh);

  const dialGeo = new THREE.CircleGeometry(0.082, 14);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x1a382c });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd66b });
  const tickGeo = new THREE.PlaneGeometry(0.015, 0.062);
  const extraGeos: THREE.BufferGeometry[] = [geo, dialGeo, tickGeo];
  const extraMats: THREE.Material[] = [mat, dialMat, ringMat];

  for (const [dx, dy, rot] of [[-0.34, -0.37, 0.6], [0, -0.36, 0], [0.34, -0.37, -0.5]] as const) {
    const face = new THREE.Mesh(dialGeo, dialMat);
    face.position.set(dx, dy, -0.565);
    const needle = new THREE.Mesh(tickGeo, ringMat);
    needle.position.set(dx, dy + 0.01, -0.56);
    needle.rotation.z = rot;
    root.add(face, needle);
  }

  let propDisc: THREE.Mesh | null = null;
  if (!spec.jet) {
    const pGeo = new THREE.RingGeometry(0.14, 0.72, 18);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xf4eee0,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    propDisc = new THREE.Mesh(pGeo, pMat);
    propDisc.position.set(0, -0.24, -2.35);
    root.add(propDisc);
    extraGeos.push(pGeo);
    extraMats.push(pMat);
  }

  return {
    root,
    propDisc,
    dispose: () => {
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
    },
  };
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface SplashDrop {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

/** Abandoned airplane that glides toward the ocean, splashes down, smokes on the surface & sinks. */
class DitchingPlane {
  readonly group = new THREE.Group();
  private readonly rig: ExteriorRig;
  private readonly realm: PlaneRealm;
  private readonly waterY: number;
  private phase: "gliding" | "floating" | "sinking" | "done" = "gliding";
  private x: number;
  private y: number;
  private z: number;
  private yaw: number;
  private pitch: number;
  private roll: number;
  private speed: number;
  private readonly targetX: number;
  private readonly targetZ: number;
  private timer = 0;
  private smokeAccum = 0;
  private propSpin = 0;
  private readonly puffs: SmokePuff[] = [];
  private readonly drops: SplashDrop[] = [];
  private splashRing: THREE.Mesh | null = null;
  private splashRingMat: THREE.MeshBasicMaterial | null = null;
  private splashAge = 0;
  private readonly puffGeo = new THREE.SphereGeometry(0.68, 7, 6);
  private readonly dropGeo = new THREE.SphereGeometry(0.28, 6, 5);
  private readonly dropMat = new THREE.MeshBasicMaterial({ color: 0xeef8ff, transparent: true, opacity: 0.88 });

  constructor(
    realm: PlaneRealm,
    kind: PlaneKind,
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    targetX: number,
    targetZ: number,
  ) {
    this.realm = realm;
    this.waterY = realm === "city" ? CITY_WATER_Y : PARK_WATER_Y;
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.pitch = -0.12;
    this.roll = 0;
    this.speed = Math.max(16, speed * 0.86);
    this.targetX = targetX;
    this.targetZ = targetZ;

    this.rig = buildPlaneExterior(kind);
    this.rig.root.position.set(x, y, z);
    this.rig.root.rotation.order = "YXZ";
    this.rig.root.rotation.set(this.pitch, this.yaw, this.roll);
    this.group.add(this.rig.root);
  }

  get finished(): boolean {
    return this.phase === "done";
  }

  get activeRealm(): PlaneRealm {
    return this.realm;
  }

  update(dt: number): void {
    if (this.phase === "done") return;
    this.timer += dt;

    if (this.phase === "gliding") {
      const dx = this.targetX - this.x;
      const dz = this.targetZ - this.z;
      const dist = Math.hypot(dx, dz);
      const wantYaw = Math.atan2(-dx, -dz);
      const diff = wrapAngle(wantYaw - this.yaw);
      const turn = clamp(diff, -1.2 * dt, 1.2 * dt);
      this.yaw = wrapAngle(this.yaw + turn);
      this.roll += (clamp(-diff * 0.7, -0.52, 0.52) - this.roll) * Math.min(1, dt * 3.5);

      const sinkRate = dist < 24 ? 11.5 : clamp((this.y - this.waterY) / Math.max(1.8, dist / this.speed), 5.5, 13);
      this.pitch = clamp(-Math.atan2(sinkRate, this.speed) - 0.05, -0.45, -0.1);
      this.x -= Math.sin(this.yaw) * this.speed * dt;
      this.z -= Math.cos(this.yaw) * this.speed * dt;
      this.y -= sinkRate * dt;

      if (this.rig.propeller) {
        this.propSpin += dt * 16;
        this.rig.propeller.rotation.z = this.propSpin;
      }

      this.smokeAccum += dt;
      if (this.smokeAccum >= 0.24) {
        this.smokeAccum = 0;
        this.spawnSmoke(this.x, this.y + 0.3, this.z, 0.65);
      }

      if (this.y <= this.waterY + 0.25) {
        this.y = this.waterY + 0.22;
        this.phase = "floating";
        this.timer = 0;
        this.spawnSplash();
        playSfx("splash");
      }
    } else if (this.phase === "floating") {
      this.speed = Math.max(0, this.speed - dt * 14);
      this.x -= Math.sin(this.yaw) * this.speed * 0.35 * dt;
      this.z -= Math.cos(this.yaw) * this.speed * 0.35 * dt;
      this.y = this.waterY + 0.18 + Math.sin(this.timer * 3.1) * 0.16;
      this.pitch = -0.14 + Math.sin(this.timer * 2.3) * 0.08;
      this.roll = Math.cos(this.timer * 2.7) * 0.14;

      this.smokeAccum += dt;
      if (this.smokeAccum >= 0.18) {
        this.smokeAccum = 0;
        this.spawnSmoke(this.x - Math.sin(this.yaw) * 1.1, this.y + 0.55, this.z - Math.cos(this.yaw) * 1.1, 1.15);
      }

      if (this.timer >= 5.2) {
        this.phase = "sinking";
        this.timer = 0;
      }
    } else if (this.phase === "sinking") {
      const t = clamp(this.timer / 3.8, 0, 1);
      this.pitch = -0.14 - t * 0.72;
      this.roll = 0.14 + t * 0.24;
      this.y = this.waterY + 0.18 - t * t * 5.6;

      if (t < 0.65) {
        this.smokeAccum += dt;
        if (this.smokeAccum >= 0.26) {
          this.smokeAccum = 0;
          this.spawnSmoke(this.x, this.waterY + 0.4, this.z, 0.9);
        }
      }

      if (this.timer >= 4.2 && this.puffs.length === 0 && this.drops.length === 0) {
        this.phase = "done";
      }
    }

    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.set(this.pitch, this.yaw, this.roll);
    this.updateParticles(dt);
  }

  private spawnSplash(): void {
    const ringGeo = new THREE.RingGeometry(0.9, 2.2, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.splashRingMat = new THREE.MeshBasicMaterial({
      color: 0xf0f8ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.splashRing = new THREE.Mesh(ringGeo, this.splashRingMat);
    this.splashRing.position.set(this.x, this.waterY + 0.14, this.z);
    this.group.add(this.splashRing);
    this.splashAge = 0;

    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 2.6 + Math.random() * 4.2;
      const m = new THREE.Mesh(this.dropGeo, this.dropMat);
      m.position.set(this.x + Math.cos(a) * 0.8, this.waterY + 0.3, this.z + Math.sin(a) * 0.8);
      const s = 0.7 + Math.random() * 0.9;
      m.scale.setScalar(s);
      this.group.add(m);
      this.drops.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 5.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        age: 0,
        life: 0.85 + Math.random() * 0.45,
      });
    }
  }

  private spawnSmoke(x: number, y: number, z: number, scale: number): void {
    const shade = 0x3a3e42 + Math.floor(Math.random() * 3) * 0x101010;
    const mat = new THREE.MeshBasicMaterial({
      color: shade,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.puffGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    mesh.scale.setScalar(scale * 0.65);
    this.group.add(mesh);
    this.puffs.push({
      mesh,
      mat,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 3.1 + Math.random() * 1.8,
      vz: (Math.random() - 0.5) * 1.4,
      age: 0,
      life: 2.2 + Math.random() * 0.8,
    });
  }

  private updateParticles(dt: number): void {
    if (this.splashRing && this.splashRingMat) {
      this.splashAge += dt;
      const t = this.splashAge / 1.4;
      if (t >= 1) {
        this.group.remove(this.splashRing);
        this.splashRing.geometry.dispose();
        this.splashRingMat.dispose();
        this.splashRing = null;
        this.splashRingMat = null;
      } else {
        const s = 1 + t * 5.2;
        this.splashRing.scale.set(s, 1, s);
        this.splashRingMat.opacity = (1 - t) * 0.82;
      }
    }

    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const d = this.drops[i];
      d.age += dt;
      d.vy -= 14.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.age >= d.life || d.mesh.position.y < this.waterY) {
        this.group.remove(d.mesh);
        this.drops.splice(i, 1);
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i -= 1) {
      const p = this.puffs[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.group.remove(p.mesh);
        p.mat.dispose();
        this.puffs.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const s = 0.65 + t * 2.4;
        p.mesh.scale.setScalar(s);
        p.mat.opacity = (1 - t) * 0.68;
      }
    }
  }

  dispose(): void {
    this.rig.dispose();
    for (const p of this.puffs) {
      this.group.remove(p.mesh);
      p.mat.dispose();
    }
    this.puffs.length = 0;
    for (const d of this.drops) this.group.remove(d.mesh);
    this.drops.length = 0;
    if (this.splashRing) {
      this.group.remove(this.splashRing);
      this.splashRing.geometry.dispose();
      this.splashRingMat?.dispose();
      this.splashRing = null;
      this.splashRingMat = null;
    }
    this.puffGeo.dispose();
    this.dropGeo.dispose();
    this.dropMat.dispose();
  }
}

function detectOceanDirection(city: CityState): { dx: number; dz: number } {
  let sx = 0;
  let sz = 0;
  const w = city.width;
  const h = city.height;
  for (let x = 0; x < w; x += 1) {
    if (city.terrain[x] === 1) sz -= 1;
    if (city.terrain[(h - 1) * w + x] === 1) sz += 1;
  }
  for (let y = 0; y < h; y += 1) {
    if (city.terrain[y * w] === 1) sx -= 1;
    if (city.terrain[y * w + (w - 1)] === 1) sx += 1;
  }
  const len = Math.hypot(sx, sz);
  if (len < 1) return { dx: 0.707, dz: 0.707 };
  return { dx: sx / len, dz: sz / len };
}

export class PlaneFlight {
  readonly group = new THREE.Group();
  readonly cityDitchGroup = new THREE.Group();
  readonly parkDitchGroup = new THREE.Group();
  readonly hud: HTMLElement;

  private readonly host: PlaneFlightHost;
  private readonly ditching: DitchingPlane[] = [];

  private phase: PlanePhase = "idle";
  private realm: PlaneRealm = "city";
  private kind: PlaneKind = "sport";
  private camMode: PlaneCamMode = "third";
  private hasPark = false;

  private x = 0;
  private y = 24;
  private z = 0;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private speed = 26;
  private throttle = 0.65;
  private takeoffTimer = 0;
  private propSpin = 0;

  private camYaw = 0;
  private camPitch = -0.14;
  private camRoll = 0;
  private camSide = 0;
  private fovCurrent = 68;

  private freefallTime = 0;
  private vy = 0;
  private chuteYaw = 0;
  private chutePitch = -0.35;

  private portalX = 0;
  private portalZ = 180;
  private oceanDirX = 0;
  private oceanDirZ = 1;
  private portalLockout = 0;

  private readonly keys = new Set<string>();
  private stickPointer = -1;
  private stickX = 0;
  private stickY = 0;
  private throttleBtn = 0;
  private lookPointer = -1;
  private lookLastX = 0;
  private lookLastY = 0;
  private lookYawOffset = 0;

  private extRig: ExteriorRig | null = null;
  private cockpitRig: CockpitRig | null = null;
  private chuteRig: ParachuteRigHandle | null = null;

  private readonly phaseEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly altEl: HTMLElement;
  private readonly thrEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly camBtn: HTMLButtonElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly exitBtn: HTMLButtonElement;
  private readonly thrWrap: HTMLElement;
  private readonly navPill: HTMLElement;
  private readonly navArrow: HTMLElement;
  private readonly navLabel: HTMLElement;
  private readonly navDist: HTMLElement;
  private readonly stickEl: HTMLElement;
  private readonly knobEl: HTMLElement;
  private readonly cloudVeil: HTMLElement;
  private readonly cloudPuffsGroup = new THREE.Group();
  private readonly cloudPuffGeo: THREE.SphereGeometry;
  private readonly cloudPuffMat: THREE.MeshBasicMaterial;
  private readonly cloudPuffs: { mesh: THREE.Mesh; ox: number; oy: number; oz: number; sc: number }[] = [];
  private cloudTrans: {
    target: "park" | "city";
    phase: "in" | "out";
    t: number;
    swapped: boolean;
  } | null = null;

  private canvas: HTMLCanvasElement | null = null;
  private cleanups: (() => void)[] = [];
  private lastSpeedText = "";
  private lastAltText = "";
  private lastThrText = "";
  private lastNavArrow = "";
  private lastNavLabel = "";
  private lastNavDist = "";
  private lastNavNear = false;
  private lastCloudOpacity = "";

  constructor(host: PlaneFlightHost) {
    this.host = host;
    this.group.visible = false;

    this.hud = document.createElement("div");
    this.hud.className = "plane-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = [
      '<div class="plane-top">',
      '  <div class="plane-info">',
      '    <span class="plane-kicker">SPORTFLIEGER</span>',
      '    <span class="plane-metrics"><b class="plane-spd">140 km/h</b> · <b class="plane-alt">28 m</b></span>',
      '  </div>',
      '  <div class="plane-top-actions">',
      '    <button type="button" class="plane-btn cam">' + SVG_CAM + '<span class="plane-cam-txt">Cockpit</span></button>',
      '    <button type="button" class="plane-btn jump">' + SVG_CHUTE + '<span>Abspringen</span></button>',
      '    <button type="button" class="plane-btn exit" aria-label="Flug beenden">' + SVG_EXIT + '<span>Raus</span></button>',
      '  </div>',
      '</div>',
      '<div class="plane-nav" hidden>',
      '  <span class="plane-nav-arrow">' + SVG_ARROW + '</span>',
      '  <span class="plane-nav-label">Erlebnispark</span>',
      '  <b class="plane-nav-dist">180 m</b>',
      '</div>',
      '<p class="plane-hint">Joystick / WASD: Lenken &amp; Höhe · C: Cockpit · F: Fallschirm</p>',
      '<div class="plane-stick" aria-label="Steuerknüppel"><div class="plane-knob"></div></div>',
      '<div class="plane-thr">',
      '  <button type="button" class="plane-tbtn up" aria-label="Mehr Schub">' + SVG_PLUS + '</button>',
      '  <span class="plane-tval">65%</span>',
      '  <button type="button" class="plane-tbtn down" aria-label="Weniger Schub">' + SVG_MINUS + '</button>',
      '</div>',
    ].join("\n");
    document.body.append(this.hud);

    this.cloudVeil = document.createElement("div");
    this.cloudVeil.className = "plane-cloud-veil";
    this.cloudVeil.hidden = true;
    this.cloudVeil.innerHTML = '<div class="pcv-bank a"></div><div class="pcv-bank b"></div><div class="pcv-bank c"></div>';
    document.body.append(this.cloudVeil);

    this.cloudPuffGeo = new THREE.SphereGeometry(1, 10, 8);
    this.cloudPuffMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const puffOffsets: readonly [number, number, number, number][] = [
      [-6.5, 1.4, -14, 4.4],
      [6.2, -0.8, -17, 4.8],
      [-3.4, -2.2, -10, 3.6],
      [4.0, 2.5, -12, 4.0],
      [0.2, 0.4, -20, 5.6],
      [-8.2, -0.6, -22, 5.0],
      [8.0, 1.2, -24, 5.2],
    ];
    for (const [ox, oy, oz, sc] of puffOffsets) {
      const m = new THREE.Mesh(this.cloudPuffGeo, this.cloudPuffMat);
      m.scale.set(sc * 1.45, sc * 0.72, sc * 1.1);
      m.position.set(ox, oy, oz);
      this.cloudPuffsGroup.add(m);
      this.cloudPuffs.push({ mesh: m, ox, oy, oz, sc });
    }
    this.cloudPuffsGroup.visible = false;
    this.group.add(this.cloudPuffsGroup);

    this.phaseEl = this.hud.querySelector(".plane-kicker")!;
    this.speedEl = this.hud.querySelector(".plane-spd")!;
    this.altEl = this.hud.querySelector(".plane-alt")!;
    this.thrEl = this.hud.querySelector(".plane-tval")!;
    this.hintEl = this.hud.querySelector(".plane-hint")!;
    this.camBtn = this.hud.querySelector(".plane-btn.cam")!;
    this.jumpBtn = this.hud.querySelector(".plane-btn.jump")!;
    this.exitBtn = this.hud.querySelector(".plane-btn.exit")!;
    this.thrWrap = this.hud.querySelector(".plane-thr")!;
    this.navPill = this.hud.querySelector(".plane-nav")!;
    this.navArrow = this.hud.querySelector(".plane-nav-arrow")!;
    this.navLabel = this.hud.querySelector(".plane-nav-label")!;
    this.navDist = this.hud.querySelector(".plane-nav-dist")!;
    this.stickEl = this.hud.querySelector(".plane-stick")!;
    this.knobEl = this.hud.querySelector(".plane-knob")!;

    this.camBtn.addEventListener("click", () => this.toggleCamera());
    this.jumpBtn.addEventListener("click", () => this.jump());
    this.exitBtn.addEventListener("click", () => this.exit("orbit"));

    const moveStick = (e: PointerEvent) => {
      const rect = this.stickEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = (e.clientX - cx) / stickSize();
      let dy = (e.clientY - cy) / stickSize();
      const d = Math.hypot(dx, dy);
      if (d > STICK_R) {
        dx = (dx / d) * STICK_R;
        dy = (dy / d) * STICK_R;
      }
      this.stickX = dx / STICK_R;
      this.stickY = dy / STICK_R;
      this.knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    this.stickEl.addEventListener("pointerdown", (e) => {
      if (!this.active) return;
      this.stickPointer = e.pointerId;
      try { this.stickEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      moveStick(e);
      e.stopPropagation();
    });
    this.stickEl.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.stickPointer) return;
      moveStick(e);
      e.stopPropagation();
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointer) return;
      this.stickPointer = -1;
      this.stickX = 0;
      this.stickY = 0;
      this.knobEl.style.transform = "";
    };
    this.stickEl.addEventListener("pointerup", endStick);
    this.stickEl.addEventListener("pointercancel", endStick);

    const bindThr = (btn: HTMLElement, dir: number) => {
      const start = (e: PointerEvent) => {
        if (!this.active) return;
        this.throttleBtn = dir;
        btn.classList.add("active");
        try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        e.stopPropagation();
      };
      const stop = () => {
        if (this.throttleBtn === dir) this.throttleBtn = 0;
        btn.classList.remove("active");
      };
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointercancel", stop);
      btn.addEventListener("lostpointercapture", stop);
    };
    bindThr(this.hud.querySelector(".plane-tbtn.up")!, 1);
    bindThr(this.hud.querySelector(".plane-tbtn.down")!, -1);
  }

  get active(): boolean {
    return this.phase !== "idle";
  }

  /** For the friends in the city: where the plane is, or the player on the parachute. */
  get figure(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string } | null {
    if (!this.active || this.realm !== "city") return null;
    const { x, y, z, speed } = this;
    if (this.phase === "parachute" || this.phase === "freefall") return { x, y, z, yaw: this.chuteYaw, pitch: 0, roll: 0, speed: 0, trick: this.phase === "parachute" ? "chute" : "fall" };
    return { x, y, z, yaw: this.yaw, pitch: this.pitch, roll: this.roll, speed, trick: this.kind };
  }

  get currentRealm(): PlaneRealm {
    return this.realm;
  }

  get currentPhase(): PlanePhase {
    return this.phase;
  }

  /** Start a flight aligned squarely on the airport runway with a clean, obstacle-clearing climb. */
  startFromAirport(city: CityState, airportCell: number, kind: PlaneKind, hasPark: boolean): void {
    this.cleanupBindings();
    this.resetCloudTransition();
    this.realm = "city";
    this.kind = kind;
    this.camMode = "third";
    this.hasPark = hasPark;
    this.phase = "takeoff";
    this.takeoffTimer = 0;
    this.portalLockout = 2.0;

    const { x: cx, y: cy } = cellCoords(city, airportCell);
    const big = isBigAirport(city, airportCell);
    const lotX = (cx + 0.5 - city.width * 0.5) * CELL_SIZE;
    const lotZ = (cy + 0.5 - city.height * 0.5) * CELL_SIZE + (big ? CELL_SIZE * 0.5 : 0);
    const runwayZ = lotZ + (big ? -5.4 : -2.2);
    const gy = cityGroundY(city, lotX, runwayZ);

    const ocean = detectOceanDirection(city);
    this.oceanDirX = ocean.dx;
    this.oceanDirZ = ocean.dz;
    const halfWorld = Math.max(city.width, city.height) * CELL_SIZE * 0.5;
    this.portalX = this.oceanDirX * (halfWorld + 42);
    this.portalZ = this.oceanDirZ * (halfWorld + 42);

    // Roll along the E-W runway toward whichever end points closer to the ocean
    const headingWest = ocean.dx < -0.15;
    const startOffset = big ? 10.6 : 3.2;
    this.x = lotX + (headingWest ? startOffset : -startOffset);
    this.z = runwayZ;
    this.y = gy + 0.85;
    this.yaw = headingWest ? Math.PI * 0.5 : -Math.PI * 0.5;
    this.camYaw = this.yaw;
    this.pitch = 0.01;
    this.roll = 0;
    this.throttle = 0.88;
    this.speed = 5.5;
    this.lookYawOffset = 0;

    this.mountRigsAndBind();
    playSfx("plane");
  }

  /** Enter the Erlebnispark airspace seamlessly out of the cloud bank from the city ocean corridor. */
  startInPark(
    kind: PlaneKind,
    camMode: PlaneCamMode,
    throttle: number,
    speed?: number,
    roll = 0,
    pitch = -0.04,
  ): void {
    this.cleanupBindings();
    this.realm = "park";
    this.kind = kind;
    this.camMode = camMode;
    this.hasPark = true;
    this.phase = "flying";
    this.portalLockout = 3.2;

    this.x = 0;
    this.y = 40;
    this.z = 96;
    this.yaw = 0;
    this.camYaw = 0;
    this.pitch = clamp(pitch, -0.18, 0.18);
    this.roll = clamp(roll, -0.45, 0.45);
    this.throttle = clamp(throttle, 0.35, 1);
    const spec = PLANE_SPECS[kind];
    this.speed = speed !== undefined
      ? clamp(speed, spec.minSpeed, spec.maxSpeed)
      : spec.minSpeed + (spec.maxSpeed - spec.minSpeed) * this.throttle;
    this.oceanDirX = 0;
    this.oceanDirZ = 1;
    this.portalX = 0;
    this.portalZ = 148;
    this.lookYawOffset = 0;

    this.mountRigsAndBind();
    this.host.flash("Anflug auf deinen Erlebnispark! Tipp auf Abspringen für den Fallschirm.");
  }

  /** Fly back seamlessly out of the cloud bank from the Erlebnispark into the city sky. */
  returnToCityFromPark(
    city: CityState,
    kind: PlaneKind,
    camMode: PlaneCamMode,
    throttle: number,
    speed?: number,
    roll = 0,
    pitch = -0.03,
  ): void {
    this.cleanupBindings();
    this.realm = "city";
    this.kind = kind;
    this.camMode = camMode;
    this.hasPark = true;
    this.phase = "flying";
    this.portalLockout = 3.6;

    const ocean = detectOceanDirection(city);
    this.oceanDirX = ocean.dx;
    this.oceanDirZ = ocean.dz;
    const halfWorld = Math.max(city.width, city.height) * CELL_SIZE * 0.5;
    this.portalX = this.oceanDirX * (halfWorld + 42);
    this.portalZ = this.oceanDirZ * (halfWorld + 42);

    this.x = this.oceanDirX * (halfWorld - 6);
    this.y = 44;
    this.z = this.oceanDirZ * (halfWorld - 6);
    this.yaw = Math.atan2(this.oceanDirX, this.oceanDirZ);
    this.camYaw = this.yaw;
    this.pitch = clamp(pitch, -0.18, 0.18);
    this.roll = clamp(roll, -0.45, 0.45);
    this.throttle = clamp(throttle, 0.35, 1);
    const spec = PLANE_SPECS[kind];
    this.speed = speed !== undefined
      ? clamp(speed, spec.minSpeed, spec.maxSpeed)
      : spec.minSpeed + (spec.maxSpeed - spec.minSpeed) * this.throttle;
    this.lookYawOffset = 0;

    this.mountRigsAndBind();
    this.host.flash("Willkommen zurück über deiner Stadt!");
  }

  private mountRigsAndBind(): void {
    this.canvas = this.host.canvas(this.realm);
    this.keys.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.throttleBtn = 0;
    this.lookPointer = -1;
    this.knobEl.style.transform = "";
    this.fovCurrent = this.baseFov();
    this.camRoll = 0;
    this.camSide = 0;
    setAudioMode("plane");

    this.clearActiveRigs();
    this.extRig = buildPlaneExterior(this.kind);
    this.cockpitRig = buildPlaneCockpit(this.kind);
    this.chuteRig = createParachuteRig();
    this.chuteRig.root.visible = false;
    this.group.add(this.extRig.root, this.cockpitRig.root, this.chuteRig.root);
    this.group.visible = true;

    this.syncRigVisibility();
    this.syncHudPhase();
    this.hud.hidden = false;
    document.body.dataset.plane = "on";

    if (this.canvas) {
      this.on(this.canvas, "pointerdown", (e: PointerEvent) => {
        if (!this.active || this.lookPointer >= 0) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        this.lookPointer = e.pointerId;
        this.lookLastX = e.clientX;
        this.lookLastY = e.clientY;
        try { this.canvas?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        e.preventDefault();
      });
      this.on(this.canvas, "pointermove", (e: PointerEvent) => {
        if (!this.active || e.pointerId !== this.lookPointer) return;
        const dx = e.clientX - this.lookLastX;
        const dy = e.clientY - this.lookLastY;
        this.lookLastX = e.clientX;
        this.lookLastY = e.clientY;
        if (this.phase === "freefall" || this.phase === "parachute") {
          this.chuteYaw -= dx * 0.0042;
          this.chutePitch = clamp(this.chutePitch - dy * 0.0038, -1.25, 0.85);
        } else {
          this.lookYawOffset = clamp(this.lookYawOffset - dx * 0.004, -1.15, 1.15);
        }
      });
      const endLook = (e: PointerEvent) => {
        if (e.pointerId === this.lookPointer) this.lookPointer = -1;
      };
      this.on(window, "pointerup", endLook);
      this.on(window, "pointercancel", endLook);
    }

    this.on(window, "keydown", (e: KeyboardEvent) => {
      if (!this.active) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.exit("orbit");
        return;
      }
      if (e.code === "KeyC" && (this.phase === "flying" || this.phase === "takeoff")) {
        e.preventDefault();
        this.toggleCamera();
        return;
      }
      if (e.code === "KeyF" && (this.phase === "flying" || this.phase === "takeoff")) {
        e.preventDefault();
        this.jump();
        return;
      }
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "KeyE", "KeyQ"].includes(e.code)) {
        e.preventDefault();
        this.keys.add(e.code);
      }
    });
    this.on(window, "keyup", (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    });
    this.on(window, "blur", () => {
      this.keys.clear();
      this.throttleBtn = 0;
      this.stickX = 0;
      this.stickY = 0;
      this.lookPointer = -1;
    });
  }

  toggleCamera(): void {
    if (!this.active || (this.phase !== "flying" && this.phase !== "takeoff" && this.phase !== "parachute")) return;
    this.camMode = this.camMode === "third" ? "first" : "third";
    this.lookYawOffset = 0;
    this.syncRigVisibility();
    this.syncHudPhase();
    playSfx("toggle");
  }

  jump(): void {
    if (!this.active || (this.phase !== "flying" && this.phase !== "takeoff")) return;
    if (this.cloudTrans) this.resetCloudTransition();

    let ditchX = this.x - Math.sin(this.yaw) * 48;
    let ditchZ = this.z - Math.cos(this.yaw) * 48;
    if (this.realm === "city") {
      ditchX = this.oceanDirX * 158 + (Math.random() - 0.5) * 36;
      ditchZ = this.oceanDirZ * 158 + (Math.random() - 0.5) * 36;
    } else {
      const angle = Math.atan2(this.x - Math.sin(this.yaw) * 30, this.z - Math.cos(this.yaw) * 30);
      ditchX = Math.sin(angle) * 172;
      ditchZ = Math.cos(angle) * 172;
    }

    const ditch = new DitchingPlane(
      this.realm,
      this.kind,
      this.x,
      this.y,
      this.z,
      this.yaw,
      this.speed,
      ditchX,
      ditchZ,
    );
    this.ditching.push(ditch);
    if (this.realm === "city") this.cityDitchGroup.add(ditch.group);
    else this.parkDitchGroup.add(ditch.group);

    this.phase = "freefall";
    this.freefallTime = 0;
    this.vy = -5.5;
    this.chuteYaw = this.yaw;
    this.chutePitch = -0.16;
    this.x += Math.cos(this.yaw) * 1.8;
    this.z -= Math.sin(this.yaw) * 1.8;
    this.y = Math.max(this.y, 14);

    updatePlaneAudio(null);
    this.syncRigVisibility();
    this.syncHudPhase();
    playSfx("whoosh");
  }

  private baseFov(): number {
    const portrait = this.host.getAspect(this.realm) < 0.85;
    if (this.camMode === "first") return portrait ? 78 : 70;
    return portrait ? 70 : 62;
  }

  private syncRigVisibility(): void {
    const flying = this.phase === "takeoff" || this.phase === "flying";
    if (this.extRig) this.extRig.root.visible = flying && this.camMode === "third";
    if (this.cockpitRig) this.cockpitRig.root.visible = flying && this.camMode === "first";
    if (this.chuteRig) {
      this.chuteRig.root.visible = this.phase === "parachute";
      this.chuteRig.setMode(this.camMode);
    }
  }

  private syncHudPhase(): void {
    const spec = PLANE_SPECS[this.kind];
    if (this.phase === "takeoff") {
      this.phaseEl.textContent = `${spec.name.toUpperCase()} · START`;
      this.camBtn.hidden = false;
      this.jumpBtn.hidden = true;
      this.thrWrap.hidden = false;
      this.hintEl.textContent = "Start von der Landebahn …";
    } else if (this.phase === "flying") {
      this.phaseEl.textContent = spec.name.toUpperCase();
      this.camBtn.hidden = false;
      this.jumpBtn.hidden = false;
      this.thrWrap.hidden = false;
      this.hintEl.textContent = this.camMode === "first"
        ? "Cockpit · Joystick/WASD: Fliegen · C: Außen · F: Fallschirm"
        : "Außenansicht · Joystick/WASD: Fliegen · C: Cockpit · F: Fallschirm";
    } else if (this.phase === "freefall") {
      this.phaseEl.textContent = "FREIER FALL";
      this.camBtn.hidden = true;
      this.jumpBtn.hidden = true;
      this.thrWrap.hidden = true;
      this.navPill.hidden = true;
      this.hintEl.textContent = "Fallschirm öffnet sich gleich …";
    } else if (this.phase === "parachute") {
      this.phaseEl.textContent = "FALLSCHIRM";
      this.camBtn.hidden = false;
      this.jumpBtn.hidden = true;
      this.thrWrap.hidden = true;
      this.navPill.hidden = true;
      this.hintEl.textContent = this.realm === "park"
        ? "Steuere deinen Landeplatz im Erlebnispark!"
        : "Steuere deinen Landeplatz · Schau aufs Meer für dein Flugzeug!";
    }
    const camTxt = this.camBtn.querySelector(".plane-cam-txt");
    if (camTxt) {
      if (this.phase === "parachute") camTxt.textContent = this.camMode === "third" ? "1st Person" : "Außen";
      else camTxt.textContent = this.camMode === "third" ? "Cockpit" : "Von hinten";
    }
  }

  /** Update active flight + any unmanned ditching airplanes. */
  update(dt: number, city: CityState): void {
    const step = Math.min(dt, 0.05);

    for (let i = this.ditching.length - 1; i >= 0; i -= 1) {
      const d = this.ditching[i];
      d.update(step);
      if (d.finished) {
        if (d.activeRealm === "city") this.cityDitchGroup.remove(d.group);
        else this.parkDitchGroup.remove(d.group);
        d.dispose();
        this.ditching.splice(i, 1);
      }
    }

    if (!this.active) return;

    if (this.portalLockout > 0) this.portalLockout = Math.max(0, this.portalLockout - step);
    const spec = PLANE_SPECS[this.kind];

    if (this.phase === "takeoff") {
      this.takeoffTimer += step;
      const t = clamp(this.takeoffTimer / 2.25, 0, 1);
      const targetSpd = spec.cruiseSpeed;
      this.speed += (targetSpd - this.speed) * Math.min(1, step * 2.5);
      // Roll down the asphalt runway, rotate nose-up before the threshold, and climb steeply over buildings
      const liftT = 0.34;
      this.pitch = t > liftT ? clamp(((t - liftT) / (1 - liftT)) * 0.36, 0, 0.34) : 0.01;
      this.x -= Math.sin(this.yaw) * this.speed * step;
      this.z -= Math.cos(this.yaw) * this.speed * step;
      if (t > liftT) {
        const climbEase = clamp((t - liftT) / 0.28, 0, 1);
        this.y += (Math.sin(this.pitch) * this.speed + 8.5 * climbEase) * step;
      }
      this.camYaw = this.yaw;
      if (this.takeoffTimer >= 2.25) {
        this.phase = "flying";
        this.syncHudPhase();
      }
      this.applyFlightPose(step, spec);
      return;
    }

    if (this.phase === "flying") {
      let turnIn = this.stickX;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) turnIn -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) turnIn += 1;
      turnIn = clamp(turnIn, -1, 1);

      let pitchIn = -this.stickY;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) pitchIn += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) pitchIn -= 1;
      pitchIn = clamp(pitchIn, -1, 1);

      let thrIn = this.throttleBtn;
      if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.keys.has("KeyE")) thrIn += 1;
      if (this.keys.has("KeyQ")) thrIn -= 1;
      if (thrIn !== 0) {
        this.throttle = clamp(this.throttle + thrIn * step * 0.55, 0.15, 1);
      }

      const targetSpeed = spec.minSpeed + (spec.maxSpeed - spec.minSpeed) * this.throttle;
      this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-step * 2.6));

      this.yaw = wrapAngle(this.yaw - turnIn * spec.turnRate * step);
      const targetRoll = -turnIn * 0.62;
      this.roll += (targetRoll - this.roll) * (1 - Math.exp(-step * 5.8));

      const targetPitch = pitchIn * 0.42;
      this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-step * 4.8));

      const cosP = Math.cos(this.pitch);
      this.x -= Math.sin(this.yaw) * cosP * this.speed * step;
      this.z -= Math.cos(this.yaw) * cosP * this.speed * step;
      this.y += (Math.sin(this.pitch) * this.speed * 0.85 + pitchIn * spec.climbRate * 0.25) * step;

      const ground = this.realm === "city"
        ? Math.max(CITY_WATER_Y, cityGroundY(city, this.x, this.z))
        : 0;
      const minY = ground + MIN_CLEARANCE;
      if (this.y < minY) {
        this.y = minY;
        if (this.pitch < 0.05) this.pitch = 0.08;
      }
      if (this.y > MAX_ALT) {
        this.y = MAX_ALT;
        if (this.pitch > 0) this.pitch = 0;
      }

      if (this.lookPointer < 0) {
        this.lookYawOffset *= Math.exp(-step * 3.5);
      }

      const maxBound = this.realm === "city"
        ? Math.max(city.width, city.height) * CELL_SIZE * 0.5 + 58
        : 164;
      const r = Math.hypot(this.x, this.z);
      if (r > maxBound) {
        const toCenter = Math.atan2(this.x, this.z);
        const turnDiff = wrapAngle(toCenter - this.yaw);
        this.yaw = wrapAngle(this.yaw + clamp(turnDiff, -1.6 * step, 1.6 * step));
        this.x = (this.x / r) * maxBound;
        this.z = (this.z / r) * maxBound;
      }

      this.updateCorridorNav();

      if (!this.cloudTrans && this.portalLockout <= 0 && (this.realm === "park" || this.hasPark)) {
        const distPortal = Math.hypot(this.portalX - this.x, this.portalZ - this.z);
        if (distPortal < 44) {
          this.cloudTrans = {
            target: this.realm === "city" ? "park" : "city",
            phase: "in",
            t: 0,
            swapped: false,
          };
          this.cloudVeil.hidden = false;
          this.cloudPuffsGroup.visible = true;
        }
      }

      if (this.cloudTrans) {
        this.stepCloudTransition(step);
      }

      this.applyFlightPose(step, spec);
      return;
    }

    if (this.phase === "freefall" || this.phase === "parachute") {
      if (this.phase === "freefall") {
        this.freefallTime += step;
        this.vy = Math.max(-22, this.vy - 18 * step);
        if (this.freefallTime >= 0.95) {
          this.phase = "parachute";
          this.vy = -5.2;
          this.syncRigVisibility();
          this.syncHudPhase();
          playSfx("chute");
        }
      } else {
        this.vy += (-4.6 - this.vy) * Math.min(1, step * 4.5);
      }

      let moveX = this.stickX;
      let moveZ = this.stickY;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) moveX -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) moveX += 1;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) moveZ -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) moveZ += 1;
      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 1) {
        moveX /= mLen;
        moveZ /= mLen;
      }

      const glideSpd = this.phase === "parachute" ? 13.5 : 8.5;
      const fwdX = -Math.sin(this.chuteYaw);
      const fwdZ = -Math.cos(this.chuteYaw);
      const rightX = Math.cos(this.chuteYaw);
      const rightZ = -Math.sin(this.chuteYaw);
      this.x += (rightX * moveX - fwdX * moveZ) * glideSpd * step;
      this.z += (rightZ * moveX - fwdZ * moveZ) * glideSpd * step;
      this.y += this.vy * step;

      if (this.realm === "park") {
        const lim = PARK_HALF_WORLD - 3;
        this.x = clamp(this.x, -lim, lim);
        this.z = clamp(this.z, -lim, lim);
      } else {
        const lim = Math.max(city.width, city.height) * CELL_SIZE * 0.5 - 6;
        this.x = clamp(this.x, -lim, lim);
        this.z = clamp(this.z, -lim, lim);
      }

      const ground = this.realm === "city"
        ? Math.max(CITY_WATER_Y, cityGroundY(city, this.x, this.z))
        : 0;
      const sway = this.phase === "parachute" ? Math.sin(performance.now() * 0.0022) * 0.06 : 0;

      if (this.chuteRig && this.phase === "parachute") {
        this.chuteRig.setMode(this.camMode);
        this.chuteRig.animate(moveX, performance.now() * 0.001);
        this.chuteRig.root.position.set(this.x, this.y, this.z);
        this.chuteRig.root.rotation.order = "YXZ";
        const fpPitch = clamp(this.chutePitch, -0.45, 0.72);
        const rigPitch = this.camMode === "first" ? fpPitch * 0.78 : 0;
        const rigRoll = this.camMode === "first" ? sway * 0.5 - moveX * 0.08 : sway - moveX * 0.08;
        this.chuteRig.root.rotation.set(rigPitch, this.chuteYaw, rigRoll);
      }

      const wantFov = this.host.getAspect(this.realm) < 0.85 ? 80 : 72;
      this.fovCurrent += (wantFov - this.fovCurrent) * Math.min(1, step * 5);
      if (this.phase === "parachute" && this.camMode === "third") {
        const camBack = 7.4;
        const camUp = 1.9;
        const cx = this.x + Math.sin(this.chuteYaw) * camBack;
        const cz = this.z + Math.cos(this.chuteYaw) * camBack;
        const cy = this.y + camUp;
        this.host.pose(this.realm, cx, cy, cz, this.chuteYaw, -0.22, this.fovCurrent, sway * 0.25);
      } else {
        const fpPitch = this.phase === "parachute" ? clamp(this.chutePitch, -0.45, 0.72) : this.chutePitch;
        this.host.pose(this.realm, this.x, this.y, this.z, this.chuteYaw, fpPitch, this.fovCurrent, sway * 0.5);
      }

      const spdText = `${Math.round(Math.abs(this.vy) * 3.6)} km/h`;
      if (this.lastSpeedText !== spdText) {
        this.lastSpeedText = spdText;
        this.speedEl.textContent = spdText;
      }
      const altText = `${Math.max(0, Math.round(this.y - ground))} m`;
      if (this.lastAltText !== altText) {
        this.lastAltText = altText;
        this.altEl.textContent = altText;
      }

      if (this.y <= ground + WALK_EYE + 0.15) {
        this.landToWalk(city);
      }
    }
  }

  private applyFlightPose(step: number, spec: PlaneSpec): void {
    this.propSpin += step * (24 + this.throttle * 34);
    if (this.extRig?.propeller) {
      this.extRig.propeller.rotation.z = this.propSpin;
    }
    if (this.cockpitRig?.propDisc) {
      this.cockpitRig.propDisc.rotation.z = this.propSpin * 0.4;
    }

    const normSpeed = clamp((this.speed - spec.minSpeed) / Math.max(1, spec.maxSpeed - spec.minSpeed), 0, 1);
    const bankNorm = clamp(Math.abs(this.roll) / 0.62, 0, 1);
    updatePlaneAudio({
      throttle: this.throttle,
      speed: normSpeed,
      jet: spec.jet,
      cockpit: this.camMode === "first",
      bank: bankNorm,
    });

    if (this.extRig) {
      this.extRig.root.position.set(this.x, this.y, this.z);
      this.extRig.root.rotation.order = "YXZ";
      this.extRig.root.rotation.set(this.pitch, this.yaw, this.roll);
    }

    const targetFov = this.baseFov() + normSpeed * (spec.jet ? 11 : 7) + bankNorm * 2.2;
    this.fovCurrent += (targetFov - this.fovCurrent) * (1 - Math.exp(-step * 5.2));

    if (this.camMode === "third") {
      const yawDiff = wrapAngle(this.yaw - this.camYaw);
      this.camYaw = wrapAngle(this.camYaw + yawDiff * (1 - Math.exp(-step * 5.6)));
      const viewYaw = wrapAngle(this.camYaw + this.lookYawOffset);
      const chaseDist = (this.kind === "jet" ? 10.6 : 9.2) + normSpeed * 1.1;
      const chaseHeight = 2.75 - this.pitch * 2.15 + bankNorm * 0.35;
      // Subtle lateral slip in banking turns makes curves feel weighted and cinematic.
      const targetSide = -this.roll * 2.5;
      this.camSide += (targetSide - this.camSide) * (1 - Math.exp(-step * 4.2));
      const rightX = Math.cos(viewYaw);
      const rightZ = -Math.sin(viewYaw);
      const cx = this.x + Math.sin(viewYaw) * chaseDist + rightX * this.camSide;
      const cz = this.z + Math.cos(viewYaw) * chaseDist + rightZ * this.camSide;
      const cy = Math.max(1.8, this.y + chaseHeight);
      const targetCamPitch = clamp(this.pitch * 0.55 - 0.14, -0.45, 0.35);
      this.camPitch += (targetCamPitch - this.camPitch) * (1 - Math.exp(-step * 5.0));
      this.camRoll += (this.roll * 0.28 - this.camRoll) * (1 - Math.exp(-step * 5.5));
      this.host.pose(this.realm, cx, cy, cz, viewYaw, this.camPitch, this.fovCurrent, this.camRoll);
    } else {
      const viewYaw = wrapAngle(this.yaw + this.lookYawOffset);
      // Subtle cockpit head-lag & high-throttle micro-hum
      this.camRoll += (this.roll * 0.68 - this.camRoll) * (1 - Math.exp(-step * 7.5));
      const vibY = Math.sin(this.propSpin * 0.6) * (0.004 + this.throttle * 0.006);
      if (this.cockpitRig) {
        this.cockpitRig.root.position.set(this.x, this.y + vibY, this.z);
        this.cockpitRig.root.rotation.order = "YXZ";
        this.cockpitRig.root.rotation.set(this.pitch, this.yaw, this.camRoll);
      }
      this.host.pose(this.realm, this.x, this.y + vibY, this.z, viewYaw, this.pitch, this.fovCurrent, this.camRoll);
    }

    const kmhText = `${Math.round(this.speed * 5.2)} km/h`;
    if (this.lastSpeedText !== kmhText) {
      this.lastSpeedText = kmhText;
      this.speedEl.textContent = kmhText;
    }
    const altText = `${Math.max(0, Math.round(this.y))} m`;
    if (this.lastAltText !== altText) {
      this.lastAltText = altText;
      this.altEl.textContent = altText;
    }
    const thrText = `${Math.round(this.throttle * 100)}%`;
    if (this.lastThrText !== thrText) {
      this.lastThrText = thrText;
      this.thrEl.textContent = thrText;
    }
  }

  private updateCorridorNav(): void {
    const show = this.phase === "flying" && (this.realm === "park" || this.hasPark);
    this.navPill.hidden = !show;
    if (!show) return;

    const dx = this.portalX - this.x;
    const dz = this.portalZ - this.z;
    const dist = Math.max(0, Math.round(Math.hypot(dx, dz) - 32));
    const bearingToPortal = Math.atan2(-dx, -dz);
    const rel = wrapAngle(this.yaw - bearingToPortal);
    const deg = (rel * 180) / Math.PI;
    const aligned = Math.abs(deg) < 24;
    const arrowTf = `rotate(${deg.toFixed(1)}deg)`;
    if (this.lastNavArrow !== arrowTf) {
      this.lastNavArrow = arrowTf;
      this.navArrow.style.transform = arrowTf;
    }
    const labelText = this.realm === "city" ? "Erlebnispark" : "Zurück zur Stadt";
    if (this.lastNavLabel !== labelText) {
      this.lastNavLabel = labelText;
      this.navLabel.textContent = labelText;
    }
    const distText = dist < 42
      ? "Einflug …"
      : aligned && dist < 140
        ? `Kurs · ${dist} m`
        : `${dist} m`;
    if (this.lastNavDist !== distText) {
      this.lastNavDist = distText;
      this.navDist.textContent = distText;
    }
    const near = dist < 85 || (aligned && dist < 140);
    if (this.lastNavNear !== near) {
      this.lastNavNear = near;
      this.navPill.classList.toggle("near", near);
    }
  }

  private landToWalk(city: CityState): void {
    const realm = this.realm;
    const yaw = this.chuteYaw;
    let lx = this.x;
    let lz = this.z;
    if (realm === "city") {
      if (cityBlocked(city, lx, lz)) {
        const spot = cityStreetStart(city, lx, lz) ?? cityStart(city, lx, lz);
        if (spot) {
          lx = spot.x;
          lz = spot.z;
        }
      }
    }
    playSfx("land");
    this.exit("walk");
    this.host.onLandWalk(realm, lx, lz, yaw);
  }

  private stepCloudTransition(step: number): void {
    const tr = this.cloudTrans;
    if (!tr) return;
    tr.t += step;
    const inDur = 0.65;
    const outDur = 0.85;
    let alpha = 0;
    if (tr.phase === "in") {
      const u = clamp(tr.t / inDur, 0, 1);
      alpha = u * u * (3 - 2 * u);
      if (u >= 1 && !tr.swapped) {
        tr.swapped = true;
        tr.phase = "out";
        tr.t = 0;
        alpha = 1;
        if (tr.target === "park") {
          this.host.onFlyToPark(this.kind, this.camMode, this.throttle, this.speed, this.roll, this.pitch);
        } else {
          this.host.onFlyToCity(this.kind, this.camMode, this.throttle, this.speed, this.roll, this.pitch);
        }
      }
    } else {
      const u = clamp(tr.t / outDur, 0, 1);
      alpha = 1 - u * u * (3 - 2 * u);
      if (u >= 1) {
        this.resetCloudTransition();
        return;
      }
    }
    const opStr = alpha.toFixed(3);
    if (this.lastCloudOpacity !== opStr) {
      this.lastCloudOpacity = opStr;
      this.cloudVeil.style.opacity = opStr;
    }
    this.cloudPuffMat.opacity = alpha * 0.72;
    // Anchor 3D cloud puffs around the aircraft and stream them past the wings
    this.cloudPuffsGroup.position.set(this.x, this.y, this.z);
    this.cloudPuffsGroup.rotation.set(0, this.yaw, 0);
    const rush = (tr.phase === "in" ? tr.t : inDur + tr.t) * 28;
    for (let i = 0; i < this.cloudPuffs.length; i += 1) {
      const p = this.cloudPuffs[i]!;
      const zLoop = ((p.oz + rush + 26) % 34) - 26;
      p.mesh.position.set(p.ox, p.oy, zLoop);
    }
  }

  private resetCloudTransition(): void {
    this.cloudTrans = null;
    this.lastCloudOpacity = "0";
    this.cloudVeil.hidden = true;
    this.cloudVeil.style.opacity = "0";
    this.cloudPuffsGroup.visible = false;
    this.cloudPuffMat.opacity = 0;
  }

  dispose(): void {
    this.exit("silent");
    this.clearDitching();
    this.cloudPuffGeo.dispose();
    this.cloudPuffMat.dispose();
    this.cloudVeil.remove();
    this.hud.remove();
  }

  exit(reason: "orbit" | "walk" | "silent" = "orbit"): void {
    if (!this.active) return;
    const prevRealm = this.realm;
    this.phase = "idle";
    this.resetCloudTransition();
    this.cleanupBindings();
    this.clearActiveRigs();
    this.group.visible = false;
    this.hud.hidden = true;
    document.body.dataset.plane = "off";
    updatePlaneAudio(null);
    setAudioMode("normal");
    if (reason === "orbit") {
      this.host.onExitToOrbit(prevRealm);
    }
  }

  /** 0.187: Cleanly dispose abandoned ditching planes on scene switch or save load. */
  clearDitching(realm?: PlaneRealm): void {
    for (let i = this.ditching.length - 1; i >= 0; i -= 1) {
      const d = this.ditching[i]!;
      if (realm && d.activeRealm !== realm) continue;
      if (d.activeRealm === "city") this.cityDitchGroup.remove(d.group);
      else this.parkDitchGroup.remove(d.group);
      d.dispose();
      this.ditching.splice(i, 1);
    }
  }

  private clearActiveRigs(): void {
    if (this.extRig) {
      this.group.remove(this.extRig.root);
      this.extRig.dispose();
      this.extRig = null;
    }
    if (this.cockpitRig) {
      this.group.remove(this.cockpitRig.root);
      this.cockpitRig.dispose();
      this.cockpitRig = null;
    }
    if (this.chuteRig) {
      this.group.remove(this.chuteRig.root);
      this.chuteRig.dispose();
      this.chuteRig = null;
    }
  }

  private cleanupBindings(): void {
    for (const off of this.cleanups) off();
    this.cleanups = [];
    this.keys.clear();
    this.stickPointer = -1;
    this.stickX = 0;
    this.stickY = 0;
    this.knobEl.style.transform = "";
    this.throttleBtn = 0;
    this.lookPointer = -1;
  }

  private on<K extends keyof WindowEventMap>(target: Window, type: K, fn: (e: WindowEventMap[K]) => void): void;
  private on<K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void): void;
  private on(target: EventTarget, type: string, fn: (e: never) => void): void {
    target.addEventListener(type, fn as EventListener, { capture: type === "keydown" });
    this.cleanups.push(() => target.removeEventListener(type, fn as EventListener, { capture: type === "keydown" }));
  }
}
