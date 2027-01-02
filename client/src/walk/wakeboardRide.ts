/**
 * 0.206: Wakeboarden am Hafen — Tow-Rope Physics, Carving, V-Wake Jumps, Mid-Air Tricks,
 * 3D Wakeboarder (buildAvatarRig + sporty life vest), Spray Particles, 3P/1P Cameras,
 * Mobile-first Parkschild HUD (2D Virtual Thumbstick + Trick Buttons) & WebAudio.
 */
import { sportGoals } from "./sportGoals.ts";
import { knownDesign, wearBoard } from "./boardStyles.ts";
import { BoardStick, BoardTurn, GrindMoves, GrindSpin, grindName, grindStick } from "./boardStick.ts";
import { PadStick } from "./padStick.ts";
import { TrickChain, chainFactor } from "./trickChain.ts";
import { WakeCourse, planWakeCourse, routeLoop, type WakeContact, type WakeObstacle } from "./wakeCourse.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { uploadUsed } from "../render/instanceUpload.ts";
import { RideCam } from "./rideCam.ts";
import { buildBoardModel } from "../render/boardModel.ts";
import { restBoard } from "./snowTerrain.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { EyeCam } from "./eyeCam.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { DOCK_TOP } from "../wake/dock.ts";
import { CABLE_LINE, isKicker, pathPoint, WAKE_SHAPES, waterAround, type BoatRoute, type CityState } from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { buildBinding, buildLifeVest } from "../render/riderGear.ts";
import { poseSitting, RiderAnimator } from "../render/riderRig.ts";
import { RIDER_JOINTS } from "../render/figureBuilder.ts";
import type { WakeBoatPose, WakePosePayload, WakeRiderPose, WakeRole } from "../../../shared/src/index.ts";
import { PlayerBoatController, RemoteBoatController, WakeRiderBrain, wrapAngle } from "./wakeboardDrive.ts";
import { JetBoatController, JetTowCard, type JetTowHost } from "./jetTow.ts";
import { CableTow, type CableRide } from "../wake/cableTow.ts";
import { BoatFloat } from "./boatFloat.ts";
import { BoardTrail, WakeTrail } from "./wakeTrail.ts";
import { PowderCloud } from "./powder.ts";
import { softDotTexture } from "../render/softDot.ts";
import { BoardFlip, BoardSpin, judgeFlipLanding, judgeSpinLanding, spinLabel, spinPoints } from "./boardSpin.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { playSfx, setAudioMode, unlockAudio, updateWakeboardAudio } from "../audio/sfx.ts";
import {
  AutoLoopBoatController,
  WAKE_WATER_Y,
  buildWakeboardBoatRig,
  findOpenWaterLoop,
  isSafeOpenWater,
  type WakeBoatController,
  type WakeBoatState,
  type WakeboardBoatRig,
} from "./wakeboardBoat.ts";

export type WakeboardTrickKind = "spin360" | "grab" | "backflip";

export interface WakeboardRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  city: CityState;
  harborCell: number;
  riderConfig?: AvatarConfig;
  /** Optional custom boat controller (future custom routes or 2-player co-op). */
  boatController?: WakeBoatController;
  /** Jetskis of friends, to hang on instead of the boat. */
  jets?: JetTowHost;
  onExit: (boatX: number, boatZ: number) => void;
  crew?: WakeCrew;
  /** Where the boat already is when joining a partner. */
  startBoat?: WakeBoatPose | null;
  /** Ride around this place instead of next to the harbour. */
  around?: { x: number; z: number };
  /** Route of the city to ride, null = a round by itself. */
  route?: BoatRoute | null;
  routeById?: (id: number) => BoatRoute | null;
  /** Cable park instead of a boat. */
  cable?: CableRide;
  /** Obstacles built in the city, drawn by the map. */
  park?: () => WakeCourse | null;
  onPose?: (pose: WakePosePayload) => void;
  /** Coop: ask the room to swap. Returns false when playing alone. */
  onSwap?: () => boolean;
  /** Height of the breaking surf waves at a place. */
  swell?: (x: number, z: number) => number;
  /** Ride is over for any reason: free the seat. */
  onEnd?: () => void;
}

export interface WakeboardPublicState {
  active: boolean;
  camMode: "3p" | "1p";
  boatX: number;
  boatZ: number;
  boatSpeedKmh: number;
  riderX: number;
  riderY: number;
  riderZ: number;
  ropeAngle: number;
  airborne: boolean;
  wipedOut: boolean;
  stylePoints: number;
  comboCount: number;
  lastTrick: string;
  tricksLanded: number;
  role: WakeRole | "watch";
}

/** Who sits where. A missing partner is played by the computer. */
export interface WakeCrew {
  role: WakeRole | "watch";
  /** Name of the human at the helm / on the rope, null = computer. */
  driver: string | null;
  rider: string | null;
  /** Looks of the human on the rope when it is somebody else. */
  riderLook?: AvatarConfig | null;
  /** The partner has asked to swap roles / the local player has asked. */
  swap?: "in" | "out" | null;
}

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

interface WakeboardRiderRig {
  root: THREE.Group;
  boardPivot: THREE.Group;
  avatar: THREE.Group;
  handleGroup: THREE.Group;
  handleAnchor: THREE.Object3D;
  animator: RiderAnimator;
}

export function buildWakeboardRiderRig(riderConfig?: AvatarConfig, ski = false): WakeboardRiderRig {
  const root = new THREE.Group();
  const boardPivot = new THREE.Group();
  root.add(boardPivot);

  const boardGoldMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.32, metalness: 0.25 });
  const vestTrimMat = new THREE.MeshStandardMaterial({ color: 0x10201b, roughness: 0.7, metalness: 0.08 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.35, metalness: 0.35 });

  // Detailed 3D twin-tip wakeboard aligned along +Z (forward)
  const deck = buildBoardModel({
    length: 1.76, width: 0.52, thickness: 0.04, rocker: 0.13, flat: 0, sidecut: 0.04, print: "waves",
    colors: { base: "#1f7f8c", a: "#e2452b", b: "#f2b33d", ink: "#10201b" },
  });
  deck.position.y = 0.024;
  boardPivot.add(deck);
  if (ski) {
    // Water skis: one under each foot, the body looks ahead
    deck.visible = false;
    boardPivot.remove(deck);
    for (const side of [-1, 1] as const) {
      const one = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 1.5).translate(0, 0.03, 0.08), new THREE.MeshStandardMaterial({ color: 0xe2452b, roughness: 0.4 }));
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.3).rotateX(-0.5).translate(0, 0.1, 0.94), new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.4 }));
      for (const mesh of [one, tip]) {
        mesh.position.x = side * 0.26;
        boardPivot.add(mesh);
      }
    }
  }

  for (const dir of ski ? [] : [-1, 1] as const) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.16), boardGoldMat);
    fin.position.set(0, -0.015, dir * 0.56);
    boardPivot.add(fin);
  }

  for (const dir of [-1, 1] as const) {
    const boot = buildBinding(0xf2b33d, true);
    boot.position.set(ski ? dir * 0.26 : 0, 0.05, ski ? 0 : dir * 0.26);
    boot.rotation.y = ski ? -Math.PI / 2 : Math.PI - dir * 0.22;
    boardPivot.add(boot);
  }

  // Elaborated resident character model (NEVER placeholder human boxes!)
  const baseCfg = riderConfig ?? defaultAvatarForSeed("wake-rider-206");
  const sportyCfg: AvatarConfig = {
    ...baseCfg,
    shirtStyle: "tee",
    accessory: baseCfg.accessory === "none" ? "sunglasses" : baseCfg.accessory,
  };
  const avatar = buildAvatarRig(sportyCfg, { articulated: true });
  avatar.scale.setScalar(0.92);
  avatar.position.set(0, 0.07, 0);
  avatar.rotation.set(0, ski ? 0 : -Math.PI * 0.5, 0);
  boardPivot.add(avatar);

  // Sporty high-visibility life vest (Schwimmweste) layered cleanly around torso
  const vest = buildLifeVest(0xe2452b, 0xf7ecd2);
  ((avatar.userData.body as THREE.Group | undefined) ?? avatar).add(vest);

  // Tow handle bar held forward in front of the wakeboarder
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0.0, 0.96, 0.56);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 10), handleMat);
  bar.rotation.z = Math.PI * 0.5;
  handleGroup.add(bar);
  for (const side of [-1, 1] as const) {
    const bridle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 6), vestTrimMat);
    bridle.position.set(side * 0.095, 0, 0.13);
    bridle.rotation.x = Math.PI * 0.5;
    bridle.rotation.z = side * 0.58;
    handleGroup.add(bridle);
  }
  const handleAnchor = new THREE.Object3D();
  handleAnchor.position.set(0, 0, 0.27);
  handleGroup.add(handleAnchor);
  boardPivot.add(handleGroup);

  const animator = new RiderAnimator(avatar, { front: 1, footY: 0.03, stance: 0.28, scale: 0.92 });
  return { root, boardPivot, avatar, handleGroup, handleAnchor, animator };
}

/** Half the board length in world units. */
const WAKE_BOARD_HALF = 0.86;

/** Seconds to land the next trick before the chain ends. */
const CHAIN_TIME = 7;
const CHAIN_KEY = "cityline-wakekette";
/** Jump start: so many metres before the line is tight the jump counts. */
const POP_WINDOW = 8;

/** Rise of the water over 1.2 m that no board climbs any more (about 63 degrees). */
const WALL = 2.4;

export class WakeboardRide {
  private host: WakeboardRideHost | null = null;
  private boatController: WakeBoatController | null = null;
  private boatRig: WakeboardBoatRig | null = null;
  private wakeTrail: WakeTrail | null = null;
  private boardTrail: BoardTrail | null = null;
  private mist: PowderCloud | null = null;
  private course: WakeCourse | null = null;
  /** Obstacle under the board, and what the slide has earned so far. */
  private onDeck: WakeObstacle | null = null;
  private deckAlong = 0;
  private slidePoints = 0;
  /** Tricks shortly after each other: every one counts more. */
  private readonly chain = new TrickChain(CHAIN_TIME);
  private bestChain = 0;
  /** Free flip: turns as long as it is held, forwards or backwards. */
  private readonly flip = new BoardFlip();
  /** Left stick: ride, and in the air spins to the sides, flips up and down. */
  private ride: PadStick | null = null;
  private leftSpin = false;
  private leftFlip = false;
  /** Right stick: only the board. */
  private right: PadStick | null = null;
  private readonly board = new BoardStick();
  private readonly turn = new BoardTurn();
  private readonly grindSpin = new GrindSpin();
  private readonly moves = new GrindMoves();
  /** How far the board was turned across in this jump, and how long. */
  private shifty = 0;
  private slideSide = false;
  private weight = 0;
  /** So long after leaving a lip or an edge a late ollie still counts. */
  private popOpen = false;
  private announced: WakeObstacle | null = null;
  /** Side of the lip in the last frame: > 0 outside the wake, < 0 inside. */
  private lipSide = 0;
  /** Jump pressed on flat water: knees load up, the pop comes at the lip. */
  private loadTimer = 0;
  private airHintAt = -9;
  private wantSpin = false;
  /** The stick was in the middle since take-off: carving over the wave must not start a spin. */
  private freeX = false;
  private freeY = false;
  private lipGap = 0;
  /** Surf waves: height under the board, how fast it went up last, and the same for the boat. */
  private swellY = 0;
  private swellVy = 0;
  private climb = 0;
  private waveJump = false;
  private readonly hull = new BoatFloat();
  /** Seconds until the board reaches the lip of the wake, if it keeps going. */
  private lipIn = 99;
  private riderRig: WakeboardRiderRig | null = null;
  private ropeSegments: THREE.Mesh[] = [];
  private ropeGeo: THREE.CylinderGeometry | null = null;
  private ropeMat: THREE.MeshStandardMaterial | null = null;
  private sprayMesh: THREE.InstancedMesh | null = null;
  private readonly sprayGeo = new THREE.PlaneGeometry(0.34, 0.34);
  // Soft drops that face the camera and stretch along their flight
  private readonly sprayMat = new THREE.MeshBasicMaterial({ color: 0xf6fcff, transparent: true, opacity: 0.8, depthWrite: false });
  private readonly dropRight = new THREE.Vector3();
  private readonly dropUp = new THREE.Vector3();
  private readonly dropFwd = new THREE.Vector3();
  private readonly dropBasis = new THREE.Matrix4();
  private readonly particles: SprayParticle[] = [];
  private readonly maxParticles = 420;
  private readonly dummy = new THREE.Object3D();

  private crew: WakeCrew = { role: "rider", driver: null, rider: null };
  private brain: WakeRiderBrain | null = null;
  private remoteRider: WakeRiderPose | null = null;
  private carveYaw = 0;
  private sendTimer = 0;
  private roleBtnEl: HTMLButtonElement | null = null;
  private crewEl: HTMLElement | null = null;

  private elapsed = 0;
  private ropeLength = 16;
  private ropeAngle = 0;
  private angVel = 0;
  private riderX = 0;
  private riderY = WAKE_WATER_Y;
  private riderZ = 0;
  private riderVy = 0;
  private airborne = false;
  private airTime = 0;
  private edgeRoll = 0;
  /** Pitch that lays the board on the water, and the float above the centre line. */
  private layPitch = 0;
  private floatY = 0;
  private boardYaw = 0;
  private jumpCooldown = 0;

  private activeTrick: WakeboardTrickKind | null = null;
  private trickProgress = 0;
  private trickDuration = 0.65;
  private readonly spin = new BoardSpin();
  private stanceYaw = 0;
  private settleYaw = 0;
  private readonly handlePos = new THREE.Vector3();
  private trickFlipPitch = 0;
  private trickGrabRoll = 0;
  private airCombo = 0;
  private airPoints = 0;
  private stylePoints = 0;
  private tricksLanded = 0;
  private lastTrickLabel = "";
  private calloutTimer = 0;
  private wipedOut = false;
  private wipeoutTimer = 0;

  private camMode: "3p" | "1p" = "3p";
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly rideCam = new RideCam("cityline-wakecam");
  private readonly camPivot = new THREE.Vector3();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  private readonly keys = new Set<string>();
  private stickX = 0;
  private stickY = 0;
  private scriptSteer: number | null = null;

  private hud: HTMLDivElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private airBadgeEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;

  get active(): boolean {
    return this.host !== null;
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    const out = this.replayList;
    out.length = 0;
    if (this.riderRig) out.push(this.riderRig.root);
    if (this.boatRig) out.push(this.boatRig.root);
    if (this.tow) out.pop();
    for (let i = 0; i < this.ropeSegments.length; i += 1) out.push(this.ropeSegments[i]!);
    return out;
  }
  outsideView(v: OutsideVisibility): void { v.set(this.riderRig?.avatar, true); }

  get state(): WakeboardPublicState {
    const b = this.boatController?.state;
    return {
      active: this.active,
      camMode: this.camMode,
      boatX: b ? b.x : 0,
      boatZ: b ? b.z : 0,
      boatSpeedKmh: b ? Math.round(b.speed * 2.15) : 0,
      riderX: this.riderX,
      riderY: this.riderY,
      riderZ: this.riderZ,
      ropeAngle: this.ropeAngle,
      airborne: this.airborne,
      wipedOut: this.wipedOut,
      stylePoints: this.stylePoints,
      comboCount: this.airCombo,
      lastTrick: this.lastTrickLabel,
      tricksLanded: this.tricksLanded,
      role: this.crew.role,
    };
  }

  start(host: WakeboardRideHost, initialCam: "3p" | "1p" = "3p"): void {
    if (this.active) this.stop(false);
    this.host = host;
    this.camMode = initialCam;
    this.baseFov = host.camera.fov;
    this.elapsed = 0;
    this.ropeAngle = 0.08;
    this.angVel = 0;
    this.riderVy = 0;
    this.airborne = false;
    this.airTime = 0;
    this.edgeRoll = 0;
    this.activeTrick = null;
    this.trickProgress = 0;
    this.spin.reset();
    this.flip.reset();
    this.turn.reset();
    this.board.reset();
    this.leftFlip = this.leftSpin = false;
    this.stanceYaw = 0;
    this.settleYaw = 0;
    this.trickFlipPitch = 0;
    this.trickGrabRoll = 0;
    this.airCombo = 0;
    this.airPoints = 0;
    this.stylePoints = 0;
    this.tricksLanded = 0;
    this.lastTrickLabel = "";
    this.calloutTimer = 0;
    this.wipedOut = false;
    this.wipeoutTimer = 0;
    this.jumpCooldown = 0;
    this.stickX = 0;
    this.stickY = 0;
    this.scriptSteer = null;
    this.particles.length = 0;

    this.crew = host.crew ?? { role: "rider", driver: null, rider: null };
    this.remoteRider = null;
    this.carveYaw = 0;
    this.sendTimer = 0;
    this.brain = null;
    this.loopPoints = null;
    this.boatController = host.boatController ?? this.makeBoatController(host, host.startBoat ?? null);
    if (this.riderIsComputer()) this.brain = new WakeRiderBrain();
    const boat = this.boatController.state;

    this.boatRig = buildWakeboardBoatRig();
    this.boatRig.root.position.set(boat.x, boat.y, boat.z);
    this.boatRig.root.rotation.set(0, boat.yaw, 0);
    host.scene.add(this.boatRig.root);

    this.wakeTrail = new WakeTrail();
    this.wakeTrail.swell = host.swell ?? null;
    this.swellY = this.swellVy = this.climb = 0;
    this.hull.reset();
    this.waveJump = false;
    this.wakeTrail.reset(boat);
    this.beginCable();
    host.scene.add(this.wakeTrail.mesh);
    this.boardTrail = new BoardTrail();
    host.scene.add(this.boardTrail.mesh);
    this.mist = new PowderCloud(host.scene);
    this.lipSide = 0;
    this.onDeck = null;
    this.slidePoints = 0;
    this.chain.reset();
    this.announced = null;
    this.bestChain = Number(localStorage.getItem(CHAIN_KEY)) || 0;
    // Whoever comes first lays the course, everybody else gets it sent
    this.courseTimer = 1;
    this.ownCourse = this.crew.role !== "watch" && this.crew.driver === null && this.crew.rider === null;
    if (this.ownCourse) this.layCourse(this.planCourse(host));
    this.loadTimer = 0;
    this.airHintAt = -9;
    this.wantSpin = false;

    this.dressRider(host);

    this.ropeGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 6);
    this.ropeMat = new THREE.MeshStandardMaterial({
      color: 0xf6eed8,
      emissive: 0x3b3424,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.ropeSegments = [];
    for (let i = 0; i < 8; i += 1) {
      const seg = new THREE.Mesh(this.ropeGeo, this.ropeMat);
      seg.frustumCulled = false;
      host.scene.add(seg);
      this.ropeSegments.push(seg);
    }

    this.sprayMat.map ??= softDotTexture();
    this.sprayMesh = new THREE.InstancedMesh(this.sprayGeo, this.sprayMat, this.maxParticles);
    this.sprayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sprayMesh.frustumCulled = false;
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
    host.scene.add(this.sprayMesh);

    this.syncRiderWorldFromRope(boat, 0);
    this.riderY = WAKE_WATER_Y;
    if (this.crew.role === "watch") return;
    this.snapCamera(boat);

    document.body.classList.add("wakeboard-mode");
    this.mountHud();
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);

    unlockAudio();
    setAudioMode("normal");
    if (this.tow) this.toDock();
    else this.showCallout(this.crew.role === "driver" ? "LEINEN LOS — DU FÄHRST DAS BOOT!" : "WAKEBOARD BEREIT — CARVE ÜBER DIE WELLE!");
  }

  /** On a box or rail, not on a ramp. */
  private get sliding(): boolean { return this.onDeck !== null && !isKicker(this.onDeck.kind); }

  private riderIsLocal(): boolean {
    return this.crew.role === "rider";
  }

  private riderIsComputer(): boolean {
    return this.crew.role === "driver" && this.crew.rider === null;
  }

  private loopPoints: { x: number; z: number }[] | null = null;

  private loop(host: WakeboardRideHost): { x: number; z: number }[] {
    return (this.loopPoints ??= host.route ? routeLoop(host.route) : findOpenWaterLoop(host.city, host.harborCell, host.around));
  }

  /** Extra obstacles only where nobody has built any for this round. */
  private planCourse(host: WakeboardRideHost): WakeObstacle[] {
    return host.cable || host.route?.pieces.length ? [] : planWakeCourse(host.city, this.loop(host), this.ropeLength, host.park?.()?.obstacles);
  }

  private contactAt(x: number, z: number): WakeContact | null {
    return this.course?.contact(x, z) ?? this.host?.park?.()?.contact(x, z) ?? null;
  }

  private makeBoatController(host: WakeboardRideHost, from: WakeBoatPose | null): WakeBoatController {
    if (from && (this.crew.role === "watch" || (this.crew.role === "rider" && this.crew.driver !== null))) return new RemoteBoatController(from);
    const auto = new AutoLoopBoatController(this.loop(host), 16.5);
    if (from) auto.takeOver(from);
    const s = auto.state;
    if (this.crew.role === "driver") return new PlayerBoatController(host.city, { x: s.x, z: s.z, yaw: s.yaw, speed: s.speed, turnRate: 0 });
    if (this.crew.role === "watch" || this.crew.driver !== null) return new RemoteBoatController({ x: s.x, z: s.z, yaw: s.yaw, speed: s.speed, turnRate: 0 });
    return auto;
  }

  private ownCourse = false;
  private courseTimer = 0;

  private layCourse(obstacles: readonly WakeObstacle[]): void {
    this.course?.dispose();
    this.onDeck = null;
    this.announced = null;
    this.course = new WakeCourse(obstacles);
    this.host!.scene.add(this.course.group);
  }

  private receiveCourse(pieces: readonly WakeObstacle[]): void {
    // Both started at the same moment: the one at the helm keeps the course
    if (this.ownCourse && this.crew.role === "driver") return;
    this.ownCourse = false;
    const now = this.course?.obstacles;
    if (now && now.length === pieces.length && now.every((o, i) => o.kind === pieces[i]!.kind && Math.abs(o.x - pieces[i]!.x) + Math.abs(o.z - pieces[i]!.z) < 0.1)) return;
    this.layCourse(pieces);
  }

  /** Change roles while riding: boat and rider stay where they are, only the controls move. */
  /** The one on the rope wears their own look, also when it is the other player. */
  private dressRider(host: WakeboardRideHost): void {
    if (this.riderRig) {
      host.scene.remove(this.riderRig.root);
      disposeObject3D(this.riderRig.root);
    }
    this.riderRig = buildWakeboardRiderRig(this.crew.role === "rider" ? host.riderConfig : this.crew.riderLook ?? undefined, host.cable?.ski);
    host.scene.add(this.riderRig.root);
  }

  setCrew(crew: WakeCrew): void {
    const host = this.host;
    if (this.jet && this.crew.role !== "watch" && (crew.role !== "rider" || crew.driver !== null)) this.leaveJet("");
    const boat = this.boatController?.state;
    if (!host || !boat) return;
    const old = this.crew;
    this.crew = crew;
    if (old.role !== crew.role || old.driver !== crew.driver) {
      this.boatController = this.makeBoatController(host, { x: boat.x, z: boat.z, yaw: boat.yaw, speed: boat.speed, turnRate: boat.turnRate });
    }
    if (old.role !== crew.role || old.rider !== crew.rider) {
      this.dressRider(host);
      this.spin.release();
      this.scriptSteer = null;
      this.remoteRider = null;
      this.brain = this.riderIsComputer() ? new WakeRiderBrain() : null;
    }
    if (crew.role === "watch") return;
    // The one who laid the course has left: it stays, and from now on it is ours
    if (!this.ownCourse && crew.driver === null && crew.rider === null) {
      this.ownCourse = true;
      if (!this.course) this.layCourse(this.planCourse(host));
    }
    if (old.role !== crew.role) {
      this.mountHud();
      this.showCallout(crew.role === "driver" ? "DU FÄHRST JETZT DAS BOOT!" : "DU BIST AUF DEM BOARD!");
    } else if (crew.swap === "in" && old.swap !== "in") {
      this.showCallout(((crew.role === "driver" ? crew.rider : crew.driver) ?? "").toUpperCase() + " MÖCHTE TAUSCHEN");
    } else if (old.driver !== crew.driver && crew.role === "rider") {
      this.showCallout(crew.driver ? crew.driver.toUpperCase() + " FÄHRT DAS BOOT!" : "DER COMPUTER ÜBERNIMMT DAS BOOT");
    } else if (old.rider !== crew.rider && crew.role === "driver") {
      this.showCallout(crew.rider ? crew.rider.toUpperCase() + " IST AM SEIL!" : "DER COMPUTER IST AM SEIL");
    }
    this.updateCrewHud();
  }

  /** Pose of the boat and/or rider from the coop partner. */
  receivePose(pose: WakePosePayload): void {
    if (!this.active) return;
    if (pose.course) this.receiveCourse(pose.course);
    if (pose.route !== undefined && this.host && !this.ownCourse && pose.route !== (this.host.route?.id ?? 0)) {
      this.host.route = this.host.routeById?.(pose.route) ?? null;
      this.loopPoints = null;
    }
    if (pose.boat && this.crew.role === "watch" && this.host && this.jet?.id !== pose.boat.jet) {
      if (pose.boat.jet && this.host.jets) this.hangOn(pose.boat.jet, pose.boat);
      else if (this.jet) this.toBoat(new RemoteBoatController(pose.boat));
    }
    if (pose.boat && this.boatController instanceof RemoteBoatController) this.boatController.receive(pose.boat);
    if (pose.rider && !this.riderIsLocal() && !this.riderIsComputer()) {
      this.remoteRider = { ...pose.rider };
      const board = knownDesign(pose.rider.board);
      const root = this.riderRig?.root;
      if (root && (root.userData.board ?? 0) !== board) {
        root.userData.board = board;
        wearBoard(root, board, this.crew.riderLook?.artBoard ?? "");
      }
    }
  }

  private sendPose(dt: number): void {
    const host = this.host;
    const boat = this.boatController?.state;
    if (!host?.onPose || !boat || this.crew.role === "watch") return;
    this.sendTimer += dt;
    if (this.sendTimer < 0.05) return;
    this.sendTimer = 0;
    const out: WakePosePayload = {};
    this.courseTimer += 0.05;
    if (this.ownCourse && this.course && this.courseTimer >= 1) {
      this.courseTimer = 0;
      out.course = this.course.obstacles.map((o) => ({ ...o }));
      out.route = host.route?.id ?? 0;
    }
    if (!(this.boatController instanceof RemoteBoatController)) out.boat = { x: boat.x, z: boat.z, yaw: boat.yaw, speed: boat.speed, turnRate: boat.turnRate, ...(this.jet ? { jet: this.jet.id } : {}) };
    if (this.riderIsLocal() || this.riderIsComputer()) {
      out.rider = {
        ropeAngle: this.ropeAngle,
        y: this.riderY,
        vy: this.riderVy,
        edge: this.edgeRoll,
        carveYaw: this.carveYaw,
        turned: this.stanceYaw + this.settleYaw + this.spin.angle + this.turn.angle,
        spinRate: this.spin.rate,
        pitch: this.trickFlipPitch,
        flip: this.flip.active ? Math.max(0.01, this.flip.part) : 0,
        trick: this.flip.active ? "backflip" : this.activeTrick ?? "",
        airborne: this.airborne,
        crashed: this.wipedOut,
        switchStance: this.stanceYaw > 0.1,
        points: this.stylePoints,
        board: this.riderIsLocal() ? sportGoals.worn : 0,
      };
    }
    host.onPose(out);
  }

  /** Follow the partner's rider: same fields as the local ride, so body, rope and spray look alike. */
  private followRemoteRider(boat: WakeBoatState, dt: number): number {
    const r = this.remoteRider;
    if (!r) {
      this.ropeAngle *= Math.exp(-dt * 2);
      this.syncRiderWorldFromRope(boat, dt);
      this.riderY = WAKE_WATER_Y + this.swellAt(this.riderX, this.riderZ) + this.wakeTrail!.sampleAt(this.riderX, this.riderZ, boat).height;
      return 0;
    }
    const k = 1 - Math.exp(-dt * 13);
    if (r.airborne) {
      r.y += r.vy * dt;
      r.vy -= 15.8 * dt;
    }
    r.turned += r.spinRate * dt;
    const wasAir = this.airborne;
    this.ropeAngle += (r.ropeAngle - this.ropeAngle) * k;
    this.riderY += (r.y - this.riderY) * (r.airborne ? 1 - Math.exp(-dt * 24) : k);
    this.riderVy = r.vy;
    this.edgeRoll += (r.edge - this.edgeRoll) * k;
    this.carveYaw += (r.carveYaw - this.carveYaw) * k;
    this.stanceYaw = r.switchStance ? Math.PI : 0;
    this.settleYaw = 0;
    const turned = this.spin.angle;
    this.spin.rate = r.spinRate;
    this.spin.angle = turned + r.spinRate * dt;
    this.spin.angle += wrapAngle(r.turned - this.stanceYaw - this.spin.angle) * k;
    this.trickFlipPitch += wrapAngle(r.pitch - this.trickFlipPitch) * (1 - Math.exp(-dt * 20));
    this.activeTrick = r.trick === "grab" || r.trick === "backflip" ? r.trick : null;
    this.trickProgress = r.flip;
    this.airborne = r.airborne;
    this.airTime = r.airborne ? this.airTime + dt : 0;
    this.wipedOut = r.crashed;
    this.stylePoints = r.points;
    this.syncRiderWorldFromRope(boat, dt);
    if (wasAir !== r.airborne) {
      if (r.airborne) this.spawnSprayBurst(this.riderX, WAKE_WATER_Y + 0.15, this.riderZ, 20, 4.4);
      else this.splashDown(r.crashed ? 1 : 0.7);
      if (!r.airborne) this.boatRig?.crew.react(r.crashed ? "shock" : "cheer", 1.8);
      if (this.crew.role !== "watch") playSfx("splash");
    } else if (!r.airborne && Math.abs(this.edgeRoll) > 0.25) {
      this.spawnSprayBurst(this.riderX, this.riderY + 0.08, this.riderZ, 1, 3);
    }
    return Math.max(-1, Math.min(1, -this.edgeRoll / 0.68));
  }

  stop(notifyHost = true): void {
    const host = this.host;
    if (!host) return;
    const bx = this.tow ? this.riderX : this.boatController?.state.x ?? 0;
    const bz = this.tow ? this.riderZ : this.boatController?.state.z ?? 0;
    host.cable?.tell(null);

    this.towCard.hide();
    this.glide.x = this.glide.z = 0;
    this.host = null;
    this.boatController = null;
    this.keys.clear();
    this.scriptSteer = null;

    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("wakeboard-mode");
    this.unmountHud();

    if (this.boatRig) {
      host.scene.remove(this.boatRig.root);
      disposeObject3D(this.boatRig.root);
      this.boatRig = null;
    }
    if (this.wakeTrail) {
      host.scene.remove(this.wakeTrail.mesh);
      this.wakeTrail.dispose();
      this.wakeTrail = null;
    }
    if (this.boardTrail) {
      host.scene.remove(this.boardTrail.mesh);
      this.boardTrail.dispose();
      this.boardTrail = null;
    }
    this.mist?.dispose();
    this.mist = null;
    this.course?.dispose();
    this.course = null;
    if (this.riderRig) {
      host.scene.remove(this.riderRig.root);
      disposeObject3D(this.riderRig.root);
      this.riderRig = null;
    }
    for (const seg of this.ropeSegments) host.scene.remove(seg);
    this.ropeSegments = [];
    this.ropeGeo?.dispose();
    this.ropeMat?.dispose();
    this.ropeGeo = null;
    this.ropeMat = null;

    if (this.sprayMesh) {
      host.scene.remove(this.sprayMesh);
      this.sprayMesh.dispose();
      this.sprayMesh = null;
    }

    if (this.crew.role === "watch") return;
    host.camera.fov = this.baseFov;
    host.camera.updateProjectionMatrix();
    updateWakeboardAudio(null);
    setAudioMode("normal");

    host.onEnd?.();
    if (notifyHost) {
      host.onExit(bx, bz);
    }
  }

  /** Wide enough in first person to see hands, board and the wake on both sides. */
  private eyeFov = 86;
  private readonly eyes = new EyeCam();
  private baseFov = 50;

  private applyFov(blend: number): void {
    const camera = this.host?.camera;
    if (!camera || this.crew.role === "watch") return;
    const want = this.camMode === "1p" ? this.eyeFov : this.baseFov;
    if (Math.abs(camera.fov - want) < 0.05) return;
    camera.fov += (want - camera.fov) * blend;
    camera.updateProjectionMatrix();
  }

  toggleCamera(mode?: "3p" | "1p"): void {
    if (!this.active) return;
    this.camMode = mode ?? (this.camMode === "3p" ? "1p" : "3p");
    if (this.camBtnEl) {
      setRideButton(this.camBtnEl, this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht");
    }
    if (this.boatController) {
      this.snapCamera(this.boatController.state);
    }
  }

  /** Further away (`factor` > 1) or closer. In first person the view gets wider or narrower. */
  zoomCamera(factor: number): void {
    if (this.camMode === "1p") {
      this.eyeFov = Math.max(62, Math.min(105, this.eyeFov * (factor > 1 ? 1.06 : 1 / 1.06)));
      return;
    }
    this.rideCam.zoomBy(factor);
  }

  resetCamera(): void {
    this.rideCam.reset();
    if (this.camMode === "1p") this.toggleCamera("3p");
  }

  setScriptSteer(value: number | null): void {
    this.scriptSteer = value === null ? null : Math.max(-1, Math.min(1, value));
  }

  triggerJump(nollie = false): boolean {
    this.ollie(0.35, nollie);
    return this.airborne;
  }

  /** Pop off the tail or the nose, anywhere on the water. Right before a lip it waits for the edge, there it lifts far more. */
  private ollie(load: number, nollie = false): void {
    if (this.tow && this.phase !== "ride") return this.dockPop();
    const swing = this.cornerPull();
    if (!this.riderIsLocal() || !this.active || this.wipedOut) return;
    if (this.airborne) {
      // A moment late on the edge still counts
      if (!this.popOpen || this.airTime > 0.16) return;
      this.popOpen = false;
      this.riderVy += 1.4 + load * 1.6;
      return;
    }
    if (this.jumpCooldown > 0) {
      this.loadTimer = Math.max(this.loadTimer, 0.3);
      return;
    }
    if (this.onDeck && isKicker(this.onDeck.kind) && this.deckAlong < 0.72) {
      // Early on the ramp: keep the knees bent, the pop comes at the edge
      this.loadTimer = 0.9;
      return;
    }
    if (this.onDeck) {
      this.launch();
      return;
    }
    if (this.swellPop()) return;
    const wake = this.wakeTrail!.sampleAt(this.riderX, this.riderZ, this.boatController!.state);
    if (wake.crestFactor >= 0.42 && wake.crestHeight >= 0.25) this.takeOff(wake.crestHeight, true);
    else if (this.lipIn < 0.4 && wake.crestHeight >= 0.25) this.loadTimer = 0.5;
    else if (this.boatController!.state.speed > 4) {
      // 1.6 m with a quick flick, 3.2 m with deep knees
      this.fly(7.2 + load * 2.9 + swing * 5, 3 + swing * 8, false);
      this.showCallout(swing > 0.35 ? "KURVEN-AIR!" : nollie ? "NOLLIE" : "OLLIE");
      if (swing > 0.35) this.airPoints += Math.round(120 * swing);
      sportGoals.tried(nollie ? "Nollie" : "Ollie");
      if (nollie) this.airPoints += 40;
    }
    this.popOpen = false;
  }

  /** Riding stick or keys: x -1 left … 1 right, y -1 back … 1 forward. */
  private leanInput(): { x: number; y: number } {
    const key = (a: string, b: string): number => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    return {
      x: key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") || this.stickX,
      y: key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") || this.stickY,
    };
  }

  /**
   * Left stick in the air: hold to a side = spin, back = backflip, forward = frontflip. Whatever it was held for on the
   * water has to come back to the middle first, for each direction on its own.
   */
  private airTricks(): void {
    if (!this.riderIsLocal()) return;
    const { x, y } = this.leanInput();
    const up = this.airborne && !this.wipedOut;
    if (!up) {
      this.freeX = this.freeY = false;
      if (this.board.knees && !this.wipedOut) this.loadTimer = Math.max(this.loadTimer, 0.12);
    } else {
      if (Math.abs(x) < 0.35) this.freeX = true;
      if (Math.abs(y) < 0.35) this.freeY = true;
    }
    const side = up && this.freeX && Math.abs(x) > (this.leftSpin ? 0.35 : 0.55) && (this.leftSpin || Math.abs(x) > Math.abs(y) * 0.8);
    const over = up && this.freeY && Math.abs(y) > (this.leftFlip ? 0.35 : 0.55) && (this.leftFlip || Math.abs(y) > Math.abs(x) * 0.8);
    if (side && !this.leftSpin) {
      if (Math.abs(this.spin.angle) < 0.05) this.airCombo += 1;
      this.spin.press(x);
      playSfx("whoosh");
    } else if (!side && this.leftSpin) this.spin.release();
    if (over && !this.leftFlip) this.startFlip(y < 0 ? 1 : -1, false);
    else if (!over && this.leftFlip) this.flip.release();
    this.leftSpin = side;
    this.leftFlip = over;
  }

  /** Right stick, J and L: the board turns under the feet, up to 90 degrees. */
  private boardTurn(): number {
    return (this.keys.has("KeyL") ? 1 : 0) - (this.keys.has("KeyJ") ? 1 : 0) || this.board.x;
  }

  /** dir 1 = backwards. */
  private startFlip(dir: 1 | -1, once: boolean): void {
    if (!this.flip.active) {
      this.airCombo += 1;
      this.lastTrickLabel = dir > 0 ? "BACKFLIP" : "FRONTFLIP";
      this.showCallout(this.lastTrickLabel);
      playSfx("whoosh");
    }
    this.flip.press(dir, once);
  }

  private launch(): boolean {
    if (!this.active || this.wipedOut || this.airborne || this.jumpCooldown > 0) return false;
    const boat = this.boatController!.state;
    if (this.onDeck) {
      // Off the slider or early off the kicker
      const x = this.riderIsLocal() ? this.leanInput().x : 0;
      this.leaveDeck(isKicker(this.onDeck.kind) ? 5 + this.deckAlong * (this.onDeck.kind === "big" ? 6.5 : 4.5) : 6.4, true);
      // Leaning to a side jumps off that way
      if (Math.abs(x) > 0.35) this.angVel += x * 0.42;
      return true;
    }
    if (this.swellPop()) return true;
    const wake = this.wakeTrail!.sampleAt(this.riderX, this.riderZ, boat);
    if (wake.crestFactor < 0.42 || wake.crestHeight < 0.25) {
      // Flat water gives no lift: load the knees and wait for the wave
      this.loadTimer = 1.1;
      return false;
    }
    this.takeOff(wake.crestHeight, true);
    return true;
  }

  /** Jump pressed on a surf wave: high up it goes at once, further down the knees load for the crest. */
  private swellPop(): boolean {
    if (this.swellY < 0.6 || this.climb < 1.2) return false;
    if (this.swellVy > this.climb * 0.6 && this.swellY < 1.4) this.loadTimer = 0.6;
    else this.waveTakeOff(true);
    return true;
  }

  /** Off the lip: a high wave, a long run-up from the side and good timing give the most air. */
  private takeOff(crestHeight: number, popped: boolean): void {
    const run = Math.min(17, Math.abs(this.angVel) * this.ropeLength);
    // With an ollie the wake never gives less than flat water
    this.fly(Math.max(popped ? 9 : 0, Math.min(12.4, 2.1 + crestHeight * (2.1 + run * 0.34) + (popped ? 2.3 : 0))), run, popped && run > 7);
  }

  /** Off the end of an obstacle. */
  private leaveDeck(vy: number, popped: boolean): void {
    const kind = this.onDeck?.kind;
    this.onDeck = null;
    this.deckAlong = 0;
    this.angVel *= 0.5;
    this.fly(vy, 9, popped && !!kind && isKicker(kind));
    if (this.slidePoints > 0) {
      sportGoals.hit("slide");
      sportGoals.tried(...this.moves.names);
      this.airPoints += Math.round(this.slidePoints);
      this.airCombo += 1;
      this.slidePoints = 0;
    }
  }

  private fly(vy: number, run: number, perfect: boolean): void {
    this.riderVy = vy;
    this.airborne = true;
    this.airTime = 0;
    this.airCombo = 0;
    this.airPoints = 0;
    this.jumpCooldown = 0.35;
    this.popOpen = vy > 0.5 && this.loadTimer <= 0;
    this.loadTimer = 0;
    this.shifty = 0;
    if (this.riderY < WAKE_WATER_Y + this.swellY + 0.7) this.spawnSprayBurst(this.riderX, this.riderY + 0.1, this.riderZ, 12 + Math.round(run * 1.4), 3.4 + run * 0.12);
    if (this.crew.role !== "watch") playSfx("splash");
    if (this.riderVy > 9.5) this.showCallout("RIESEN-SPRUNG!");
    else if (perfect) this.showCallout("PERFEKTER ABSPRUNG!");
    // Holding the spin button into the jump starts turning as soon as the board is off the water
    if (this.wantSpin) this.startSpin(null);
  }

  /** Free spin: turns as long as it is held. */
  setSpinHeld(held: boolean): void {
    this.wantSpin = held && this.riderIsLocal();
    if (!held) {
      this.spin.release();
      return;
    }
    if (!this.active || !this.riderIsLocal() || this.wipedOut || this.spin.held) return;
    this.startSpin(null);
  }

  private startSpin(autoStop: number | null): void {
    if (!this.airborne) return this.trickNeedsAir();
    if (Math.abs(this.spin.angle) < 0.05) this.airCombo += 1;
    const { x } = this.leanInput();
    this.spin.press(Math.abs(x) > 0.15 ? x : this.scriptSteer ?? 0, autoStop);
    playSfx("whoosh");
  }

  /** Tricks belong in the air: on the water the buttons only explain what to do. */
  private trickNeedsAir(): void {
    if (this.crew.role === "rider" && this.elapsed - this.airHintAt > 2.5) {
      this.airHintAt = this.elapsed;
      this.showCallout("ERST SPRINGEN, DANN DREHEN");
    }
  }

  triggerTrick(kind: WakeboardTrickKind): boolean {
    return this.riderIsLocal() && this.startTrick(kind);
  }

  private startTrick(kind: WakeboardTrickKind): boolean {
    if (!this.active || this.wipedOut) return false;
    if (!this.airborne) {
      this.trickNeedsAir();
      return false;
    }
    if (kind === "spin360") {
      if (this.spin.held) return false;
      this.startSpin(Math.abs(this.spin.angle) + Math.PI * 2);
      return this.airborne;
    }
    if (kind === "backflip") {
      if (this.flip.active) return false;
      this.startFlip(1, true);
      return true;
    }
    if (this.activeTrick) return false;

    this.activeTrick = kind;
    this.trickProgress = 0;
    this.trickDuration = 0.52;
    const basePts = 200;
    this.airCombo += 1;
    const pts = Math.round(basePts * (1 + (this.airCombo - 1) * 0.5));
    this.airPoints += pts;

    const label = "INDY GRAB";
    sportGoals.tried("Indy Grab");
    this.lastTrickLabel = label + " +" + pts;
    this.showCallout(this.airCombo > 1 ? this.airCombo + "× COMBO · " + label + " +" + pts : label + " +" + pts);
    playSfx("whoosh");
    return true;
  }

  step(dt: number): void {
    const host = this.host;
    if (!host || !this.boatController || !this.boatRig || !this.wakeTrail || !this.riderRig) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - clampedDt);

    this.airTricks();
    if (this.tow) return this.stepCable(clampedDt);
    const lean = this.leanInput();
    let throttleInput = this.riderIsLocal() ? 0 : lean.y;
    let steerInput = lean.x;
    if (this.scriptSteer !== null) steerInput = this.scriptSteer;
    if (this.boatController instanceof PlayerBoatController) this.boatController.setInput(steerInput, throttleInput);
    else this.boatController.setSpeedFactor?.(1.0 + throttleInput * 0.24);

    this.offerJet(clampedDt);
    const boat = this.boatController.step(clampedDt, this.elapsed);
    this.floatBoat(boat, clampedDt);
    this.boatRig.root.position.set(boat.x, boat.y, boat.z);
    this.boatRig.root.rotation.set(0, boat.yaw, 0);
    this.boatRig.hull.rotation.set(-boat.pitch - this.hull.tilt, 0, boat.roll);
    this.boatRig.propeller.rotation.z += clampedDt * 22;
    this.wakeTrail.update(boat, clampedDt, this.elapsed);
    this.course?.update(clampedDt, boat.x, boat.z, [boat]);

    if (Math.random() < 0.72) {
      const sinY = Math.sin(boat.yaw);
      const cosY = Math.cos(boat.yaw);
      const side = (Math.random() - 0.5) * 1.4;
      this.spawnParticle(
        boat.x - sinY * 2.7 + cosY * side,
        WAKE_WATER_Y + 0.14 + this.hull.lift,
        boat.z - cosY * 2.7 - sinY * side,
        -sinY * 3.5 + cosY * side * 1.8,
        1.2 + Math.random() * 1.5,
        -cosY * 3.5 - sinY * side * 1.8,
        0.42 + Math.random() * 0.25,
        0.95 + Math.random() * 0.65,
      );
    }

    let steer = 0;
    if (this.riderIsLocal()) steer = steerInput;
    else if (this.brain) {
      const act = this.brain.step(clampedDt, boat.speed, this.ropeAngle, this.airborne);
      steer = act.steer;
      if (act.trick === "jump") this.launch();
      else if (act.trick) this.startTrick(act.trick);
    }
    if (this.riderIsLocal() || this.brain) this.simulateRider(boat, clampedDt, steer);
    else steer = this.followRemoteRider(boat, clampedDt);
    this.poseRider(boat, clampedDt, steer);
    this.sendPose(clampedDt);
  }

  /** Cable park: waiting on the dock, on the rope, sliding on after letting go, swimming. */
  private phase: "dock" | "splash" | "ride" | "glide" | "swim" = "ride";
  private tow: CableTow | null = null;
  private dockY = -9;
  private phaseTime = 0;
  private popped = false;
  private called = false;
  private laps = 0;
  private heading = 0;
  private drift = 0;
  private swimEl: HTMLElement | null = null;
  /** Off the rope the body is posed as if a boat went ahead of it. */
  private readonly ghost: WakeBoatState = { x: 0, y: WAKE_WATER_Y, z: 0, yaw: 0, speed: 0, turnRate: 0, roll: 0, pitch: 0, towerWorld: new THREE.Vector3() };

  get onCable(): boolean { return this.tow !== null; }

  private beginCable(): void {
    this.ropeLength = CABLE_LINE;
    this.slack = 0;
    this.tow = this.boatController instanceof CableTow ? this.boatController : null;
    this.dockY = -9;
    this.phase = "ride";
    if (!this.tow) return;
    // No boat, no wake
    this.boatRig!.root.visible = false;
    this.wakeTrail!.mesh.visible = false;
    this.wakeTrail!.sampleAt = () => ({ height: 0, crestFactor: 0, lateralOffset: 0, distBehind: 0, crestSide: 0, crestOffset: 99, crestHeight: 0 });
  }

  private setPhase(phase: WakeboardRide["phase"]): void {
    this.phase = phase;
    this.phaseTime = 0;
    if (phase !== "dock") this.riderRig?.avatar.position.set(0, 0.07, 0);
    if (this.swimEl) this.swimEl.hidden = phase !== "swim";
    const go = this.hud?.querySelector<HTMLButtonElement>('[data-act="letgo"]');
    if (go) go.hidden = phase !== "ride";
    if (phase !== "ride" && phase !== "dock") this.host?.cable?.tell(null);
    this.updateCrewHud();
  }

  /** Loose rope in metres, the swing out of a bend, and how long ago the board was cut far to a side. */
  private slack = 0;
  private whip = 0;
  private bend = 0;
  private wide = 0;
  private wideFor = 9;
  /** 0..1: how hard the rider leans to the outside of the bend. */
  private edge = 0;
  private rideSpeed = 0;
  private readonly was = { x: 0, z: 0 };

  /** 0..1: right before and in a bend the rope swings the rider round and lifts far more. */
  private cornerPull(): number {
    const { tow } = this;
    if (!tow || this.phase !== "ride") return 0;
    const { marks, length } = tow.ride.path;
    let best = 0;
    for (const mark of marks) {
      // The carrier 20 m before the mast up to 14 m past it: the rider is just coming to the bend
      const gap = ((tow.s - mark + length * 1.5) % length) - length / 2;
      best = Math.max(best, gap < 0 ? 1 - Math.max(0, -gap - 6) / 14 : 1 - Math.max(0, gap - 4) / 12);
    }
    return Math.max(0, best) * (0.7 + 0.3 * Math.min(1, Math.abs(this.angVel)) + 0.4 * this.edge);
  }

  /** Out of every bend comes a push. From far out cut back hard: the rope hangs loose, then it tugs. */
  private pullRope(dt: number, steer: number): void {
    const boat = this.tow!.state;
    const turn = Math.abs(boat.turnRate);
    // Leaning to the outside before and in the bend: that flings the rider out
    const { path } = this.tow!.ride;
    const ahead = pathPoint(path, this.tow!.s + 16).yaw - pathPoint(path, this.tow!.s - 2).yaw;
    const way = Math.atan2(Math.sin(ahead), Math.cos(ahead));
    const out = Math.abs(way) > 0.12 ? Math.sign(way) : turn > 0.2 ? Math.sign(boat.turnRate) : 0;
    const lean = out !== 0 ? Math.max(0, steer * out) : 0;
    this.edge += (lean - this.edge) * Math.min(1, dt * (lean > this.edge ? 3.5 : 1.4));
    if (out !== 0 && !this.airborne) this.angVel += out * turn * this.edge * 3.6 * dt;
    this.bend = Math.max(this.bend, turn);
    if (this.bend > 0.35 && turn < this.bend * 0.45) {
      this.whip = Math.min(1.5, this.bend * 1.3 * (1 + this.edge * 0.4));
      if (this.edge > 0.5 && !this.airborne) this.showCallout("KURVENSCHWUNG!");
      this.bend = 0;
      if (!this.airborne) this.spawnSprayBurst(this.riderX, this.riderY + 0.1, this.riderZ, 12, 4);
    }
    // The push: the rider runs up to the carrier, afterwards the rope pays out again
    const tow = this.tow!;
    tow.boost += (this.whip * 0.28 - tow.boost) * Math.min(1, dt * 5);
    let take = (this.whip - 0.45) * 7;
    this.whip = Math.max(0, this.whip - dt * 0.45);
    const side = Math.sign(this.ropeAngle);
    this.wideFor += dt;
    if (Math.abs(this.ropeAngle) > 0.5 && steer * side > 0.3) [this.wide, this.wideFor] = [side, 0];
    if (this.wide !== 0 && this.wideFor < 0.6 && steer * this.wide < -0.5 && !this.airborne) {
      this.slack = Math.max(this.slack, 2.6);
      this.angVel -= this.wide * 0.55;
      this.wide = 0;
    }
    const before = this.slack;
    if (take <= 0) take = -Math.min(1.6, 0.7 + this.slack * 0.4);
    this.slack = Math.max(0, Math.min(3.6, this.slack + take * dt));
    // Tight again with a tug
    if (before > 0 && this.slack === 0) this.angVel += Math.sign(steer || this.angVel) * 0.3 * Math.abs(steer);
    this.ropeLength = CABLE_LINE - this.slack;
    const speed = Math.hypot(this.riderX - this.was.x, this.riderZ - this.was.z) / Math.max(0.001, dt);
    if (speed < 60) this.rideSpeed += (speed - this.rideSpeed) * Math.min(1, dt * 5);
    [this.was.x, this.was.z] = [this.riderX, this.riderZ];
  }

  /** Back on the dock, the next carrier is on its way. */
  toDock(): void {
    const { tow } = this;
    if (!tow) return;
    tow.fetch();
    this.slack = this.whip = this.bend = this.wide = this.edge = 0;
    this.ropeLength = CABLE_LINE;
    this.laps = 0;
    this.popped = this.called = false;
    this.wipedOut = this.airborne = false;
    this.riderVy = this.ropeAngle = this.angVel = 0;
    this.airPoints = this.airCombo = 0;
    this.onDeck = null;
    this.spin.reset();
    this.flip.reset();
    this.trickFlipPitch = 0;
    this.stanceYaw = this.settleYaw = 0;
    this.setPhase("dock");
    this.atDock();
    this.snapCamera(this.ghostAhead(0));
    const { jump, mate } = tow.ride;
    this.showCallout(mate ? `WARTE AUF ${mate.name.toUpperCase()}` : jump ? "SPRING, WENN „JETZT“ KOMMT" : "SITZSTART: GLEICH GEHT ES LOS");
  }

  private atDock(): void {
    const { path, start, side } = this.tow!.ride;
    const at = pathPoint(path, start);
    this.heading = at.yaw;
    this.riderX = at.x + Math.cos(at.yaw) * side;
    this.riderZ = at.z - Math.sin(at.yaw) * side;
    this.dockY = this.riderY = DOCK_TOP;
  }

  /** Sitting start: on the boards of the dock, legs stretched out to the board across in front. */
  private sitDown(): void {
    const rig = this.riderRig!;
    const { ski } = this.tow!.ride;
    const low = 0.16 - RIDER_JOINTS.hipsY * 0.92;
    rig.boardPivot.rotation.set(0, ski ? 0 : Math.PI / 2, 0);
    if (ski) rig.avatar.position.set(0, low, -0.72);
    else rig.avatar.position.set(0.72, low, 0);
    const foot = (0.12 - low) / 0.92;
    poseSitting(rig.avatar, { foot: [ski ? 0.28 : 0.26, foot, 0.76], hand: [0.14, foot + 0.42, 0.5], bend: 0.18, kneesOut: 0.2 });
    // The bar lies in the hands
    rig.handleGroup.position.set(ski ? 0 : 0.26, low + (foot + 0.44) * 0.92, ski ? -0.24 : 0);
    rig.handleGroup.rotation.set(0, ski ? 0 : -Math.PI / 2, 0);
    rig.root.updateMatrixWorld(true);
  }

  private ghostAhead(speed: number): WakeBoatState {
    const g = this.ghost;
    g.x = this.riderX + Math.sin(this.heading) * this.ropeLength;
    g.z = this.riderZ + Math.cos(this.heading) * this.ropeLength;
    g.yaw = this.heading;
    g.speed = speed;
    g.towerWorld.set(g.x, WAKE_WATER_Y + 2.5, g.z);
    return g;
  }

  /** Jump pressed on the dock. */
  private dockPop(): void {
    const { tow } = this;
    if (!tow || this.phase !== "dock" || !tow.ride.jump || tow.ride.mate) return;
    if (tow.past < tow.tight - POP_WINDOW) {
      if (tow.past > -4) this.missStart("ZU FRÜH!");
    } else this.popped = true;
  }

  private missStart(text: string): void {
    this.dockY = -9;
    this.wipedOut = true;
    this.airborne = false;
    this.riderX += Math.sin(this.heading) * 4 - Math.cos(this.heading) * Math.sign(this.tow!.ride.side) * 2.6;
    this.riderZ += Math.cos(this.heading) * 4 + Math.sin(this.heading) * Math.sign(this.tow!.ride.side) * 2.6;
    this.riderY = WAKE_WATER_Y - 0.4;
    this.splashDown(0.8);
    playSfx("splash");
    sportGoals.failed();
    this.setPhase("splash");
    this.showCallout(text + " GLEICH NOCH MAL");
  }

  /** Off the rope: the board slides on as long as it is fast. */
  letGo(): void {
    if (!this.tow || this.phase !== "ride") return;
    this.slideOff();
    this.showCallout("LOSGELASSEN");
  }

  private slideOff(): void {
    const boat = this.tow!.state;
    this.heading = Math.atan2(boat.x - this.riderX, boat.z - this.riderZ);
    this.drift = Math.max(boat.speed, Math.min(26, this.rideSpeed));
    this.ropeAngle = this.angVel = this.slack = 0;
    this.ropeLength = CABLE_LINE;
    this.onDeck = null;
    this.setPhase("glide");
  }

  private stepCable(dt: number): void {
    const tow = this.tow!;
    const host = this.host!;
    const lean = this.leanInput();
    const steer = this.scriptSteer ?? lean.x;
    this.phaseTime += dt;
    let boat: WakeBoatState = tow.state;
    let side = 0;
    if (this.phase === "dock") {
      const { mate, jump } = tow.ride;
      tow.step(dt);
      let off = tow.past >= tow.tight && tow.past < tow.tight + 20;
      if (mate) {
        // Only the carrier of the friend counts
        const s = tow.mateS();
        if (s !== null) {
          tow.s = s;
          tow.place(0);
        }
        off = s !== null && tow.past >= tow.tight - 2 && tow.past < tow.tight + 16;
      } else {
        host.cable!.tell(tow.s);
        if (jump && !this.called && tow.past >= tow.tight - POP_WINDOW) {
          this.called = true;
          this.showCallout("JETZT!");
        }
      }
      this.atDock();
      if (off && !mate && jump && !this.popped && tow.past < tow.tight + 2.5) off = false;
      if (off && !mate && jump && !this.popped) this.missStart("ZU SPÄT!");
      else if (off && !jump && Math.abs(steer) > 0.85) this.missStart("ZU VIEL GELENKT!");
      else if (off) {
        const at = tow.state;
        const trail = Math.atan2(at.x - this.riderX, at.z - this.riderZ);
        this.ropeAngle = Math.atan2(Math.sin(trail - at.yaw), Math.cos(trail - at.yaw));
        this.dockY = -9;
        tow.laps = 1;
        this.laps = 1;
        this.setPhase("ride");
        this.riderY = WAKE_WATER_Y + 0.4;
        if (jump) {
          this.fly(7.4, 6, false);
          this.airPoints = 150;
          this.showCallout("SPRUNGSTART! +150");
        } else this.showCallout("LOS GEHT’S!");
      } else boat = this.ghostAhead(0);
    } else if (this.phase === "ride") {
      if (tow.ride.mate) tow.join(dt);
      tow.step(dt);
      host.cable!.tell(tow.s);
      side = steer;
      this.pullRope(dt, steer);
      this.simulateRider(boat, dt, steer);
      if (tow.laps !== this.laps) {
        this.laps = tow.laps;
        this.updateCrewHud();
        this.showCallout(`RUNDE ${this.laps}`);
      }
      if (this.wipedOut) {
        this.slideOff();
        this.drift *= 0.55;
      }
    } else if (this.phase === "splash") {
      boat = this.ghostAhead(0);
      if (this.phaseTime > 1.5) this.toDock();
    } else {
      const swim = this.phase === "swim";
      if (swim) {
        this.heading += -steer * dt * 1.9;
        this.drift += (Math.max(-0.3, lean.y) * 5 - this.drift) * Math.min(1, dt * 3);
      } else {
        this.heading += -steer * dt * Math.min(0.9, this.drift * 0.09);
        this.drift = Math.max(0, this.drift - dt * (this.wipedOut ? 6 : 1.1 + this.drift * 0.22));
      }
      const nx = this.riderX + Math.sin(this.heading) * this.drift * dt;
      const nz = this.riderZ + Math.cos(this.heading) * this.drift * dt;
      if (waterAround(host.city, nx, nz, 0.8)) [this.riderX, this.riderZ] = [nx, nz];
      else this.drift = 0;
      const water = WAKE_WATER_Y + this.swellAt(this.riderX, this.riderZ);
      if (this.airborne) {
        this.airTime += dt;
        this.riderVy -= 15.8 * dt;
        this.riderY += this.riderVy * dt;
        if (this.riderY <= water) {
          this.airborne = false;
          this.spin.reset();
          this.flip.reset();
          this.trickFlipPitch = 0;
          this.splashDown(0.6);
        }
      } else {
        // The slower, the deeper
        const deep = this.wipedOut ? 0.75 : Math.max(0, 1 - this.drift / 4.5) * 0.75;
        this.riderY += (water - deep - this.riderY) * Math.min(1, dt * 7);
      }
      if (!swim && !this.airborne && this.drift < 0.8) {
        this.wipedOut = true;
        this.setPhase("swim");
      }
      if (swim) {
        const dock = pathPoint(tow.ride.path, tow.ride.start);
        if (Math.hypot(dock.x - this.riderX, dock.z - this.riderZ) < 6) this.toDock();
      }
      boat = this.ghostAhead(this.drift);
      side = swim ? 0 : steer;
    }
    this.poseRider(boat, dt, side);
    if (this.phase === "dock" && !tow.ride.jump) this.sitDown();
    const tied = this.phase === "ride" || (this.phase === "dock" && tow.past > 0 && tow.past < tow.tight + 4);
    for (const seg of this.ropeSegments) seg.visible = tied;
    if (tied && this.phase === "dock") this.updateRopeMesh(tow.state.towerWorld, this.riderRig!.handleAnchor.getWorldPosition(this.tmpA));
  }

  /** For friends: where the rider is and how it leans. */
  get cablePose(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string; grinding: boolean; airborne: boolean; lookSeed: number; gear: "cable"; kit?: number } | null {
    if (!this.tow) return null;
    const tied = this.phase === "ride";
    return {
      x: this.riderX, y: this.riderY, z: this.riderZ, yaw: this.boardYaw + this.stanceYaw + this.settleYaw + this.spin.angle + this.turn.angle, pitch: this.trickFlipPitch + this.layPitch, roll: this.edgeRoll,
      speed: tied ? this.tow.state.speed : 0, trick: this.wipedOut ? "STURZ" : "", grinding: this.sliding, airborne: this.airborne, lookSeed: 1, gear: "cable", ...(this.tow.ride.ski ? { kit: 1 } : {}),
    };
  }

  private swellAt(x: number, z: number): number {
    return this.host?.swell?.(x, z) ?? 0;
  }

  /** The boat lies on the waves and splashes when it drops off one. */
  private floatBoat(boat: WakeBoatState, dt: number): void {
    if (this.hull.step(boat.x, boat.z, boat.yaw, dt, (x, z) => this.swellAt(x, z))) {
      this.boatRig?.crew.react("cheer", 1.2);
      for (let i = 0; i < 14; i += 1) this.spawnParticle(boat.x + (Math.random() - 0.5) * 2.4, WAKE_WATER_Y + this.hull.lift + 0.2, boat.z + (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 7, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 7, 0.6, 1);
    }
    boat.y += this.hull.lift;
    boat.towerWorld.y += this.hull.lift;
  }

  /** Off a surf wave: the climb up the face becomes height. */
  private waveTakeOff(popped: boolean): void {
    const vy = Math.min(13.5, 1.4 + this.climb * 0.66 + (popped ? 3 : 0));
    this.fly(vy, 10, false);
    this.waveJump = true;
    if (vy > 4) this.showCallout(vy > 9.5 ? "RIESIGER WELLENSPRUNG!" : "WELLENSPRUNG!");
    this.climb = 0;
  }

  /** Rope pendulum, wake jumps, tricks and landings. */
  private simulateRider(boat: WakeBoatState, clampedDt: number, steer: number): void {
    const host = this.host!;
    // With a human at the helm the rider trails behind in tight turns
    if (this.boatController!.freeDrive) this.ropeAngle -= boat.turnRate * clampedDt * (this.tow ? 0.5 * (1 - this.edge) : 0.6);

    if (this.wipedOut) {
      this.wipeoutTimer -= clampedDt;
      this.ropeAngle *= Math.max(0, 1 - clampedDt * 2.4);
      this.angVel *= 0.85;
      if (this.wipeoutTimer <= 0) {
        this.wipedOut = false;
        this.showCallout("WIEDER AUF DEM BOARD!");
      }
    } else {
      // The rope holds at the far edge; from there the cut toward the wake is fastest
      const cut = steer * this.ropeAngle < 0 ? 1 + 0.45 * Math.min(1, Math.abs(this.ropeAngle)) : 1;
      const carveForce = this.airborne ? steer * 1.15 : steer * 6.2 * cut;
      const pendulumRestore = this.slack > 0.8 ? 0 : this.airborne
        ? -Math.sin(this.ropeAngle) * 0.6
        : -Math.sin(this.ropeAngle - (this.host!.cable?.mate ? 0.12 : 0)) * 1.5 - Math.pow(this.ropeAngle, 5) * 4.2;
      const centrifugal = this.tow ? 0 : -boat.turnRate * 0.55;
      this.angVel += (carveForce + pendulumRestore + centrifugal) * clampedDt;
      this.angVel *= Math.exp(-(this.airborne ? 1.2 : 3.4) * clampedDt);
      this.ropeAngle += this.angVel * clampedDt;

      const maxAngle = this.tow ? 1.05 + this.edge * 0.1 : 1.18;
      if (this.ropeAngle > maxAngle) {
        this.ropeAngle = maxAngle;
        this.angVel = Math.min(0, this.angVel * -0.2);
      } else if (this.ropeAngle < -maxAngle) {
        this.ropeAngle = -maxAngle;
        this.angVel = Math.max(0, this.angVel * -0.2);
      }

      const sinB = Math.sin(boat.yaw + this.ropeAngle);
      const cosB = Math.cos(boat.yaw + this.ropeAngle);
      const testX = boat.x - sinB * this.ropeLength;
      const testZ = boat.z - cosB * this.ropeLength;
      if (!isSafeOpenWater(host.city, testX, testZ, 2.2)) {
        this.ropeAngle *= Math.max(0, 1 - clampedDt * 5.0);
        this.angVel *= 0.6;
      }
    }

    this.syncRiderWorldFromRope(boat, clampedDt);

    const wake = this.wakeTrail!.sampleAt(this.riderX, this.riderZ, boat);
    // Slow boat: the board sinks in
    const sink = Math.max(0, Math.min(1, (6 - boat.speed) / 6)) * 0.6;
    const touch = this.wipedOut ? null : this.contactAt(this.riderX, this.riderZ);
    const swell = this.swellAt(this.riderX, this.riderZ);
    this.swellVy = Math.max(-20, Math.min(15, (swell - this.swellY) / clampedDt));
    this.swellY = swell;
    this.climb = Math.max(this.climb * Math.exp(-clampedDt * 2.6), this.swellVy);
    const waterY = WAKE_WATER_Y + wake.height + swell - sink;
    // Coming from the side the deck is a wall: only what is hardly higher than the board carries it
    const deckY = touch ? WAKE_WATER_Y + touch.height : -99;
    const carried = touch !== null && deckY > waterY - 0.05 && (this.onDeck === touch.obstacle || (this.onDeck !== null && Math.abs(this.riderY - deckY) < 1.1) || this.riderY > deckY - 0.55);
    const surfaceY = carried ? deckY : waterY;
    if (touch && !carried && !this.airborne) {
      // Nudged off the side
      this.angVel = (Math.sign(touch.beside) || 1) * 0.9;
      this.ropeAngle += this.angVel * clampedDt;
    }

    this.checkRecord(this.chain.step(clampedDt, this.airborne || this.onDeck !== null));
    this.announce(boat.yaw);

    if (!this.airborne && !this.wipedOut && this.onDeck && !carried) {
      // Over the edge: a kicker throws high, the slider just ends
      if (isKicker(this.onDeck.kind) && this.deckAlong > 0.6) this.leaveDeck((this.onDeck.kind === "big" ? 5.6 : 3.4) + boat.speed * 0.27 + (this.loadTimer > 0 || this.wantSpin ? 2.2 : 0), this.loadTimer > 0);
      else this.leaveDeck(1.6, false);
    } else if (!this.airborne && !this.wipedOut && carried) {
      const deck = touch!;
      this.riderY = surfaceY;
      this.loadTimer = Math.max(0, this.loadTimer - clampedDt);
      this.lipSide = 0;
      if (this.onDeck !== deck.obstacle) {
        this.onDeck = deck.obstacle;
        this.slidePoints = 0;
        this.jumpCooldown = Math.min(this.jumpCooldown, 0.08);
        this.slideSide = Math.random() < 0.5;
        const initName = isKicker(deck.obstacle.kind) ? "" : grindName(this.turn.angle, this.riderIsLocal() ? this.leanInput().y : 0, this.slideSide, false);
        this.moves.start(initName);
        if (initName) this.showCallout(initName.toUpperCase());
        if (this.crew.role !== "watch") playSfx("click");
      }
      this.deckAlong = deck.along;
      if (!isKicker(deck.obstacle.kind)) {
        // The board finds the middle of the box by itself, the stick only leans it
        this.angVel += (-deck.beside * 0.55 - this.angVel) * Math.min(1, clampedDt * 9);
        if (deck.height > 0.2) {
          this.slidePoints += 190 * clampedDt;
          const y = this.riderIsLocal() ? this.leanInput().y : 0;
          const change = this.moves.step(clampedDt, grindName(this.turn.angle, y, this.slideSide, false));
          if (change) {
            if (this.moves.count >= 2 && change.fresh) this.slidePoints += 150;
            this.showCallout(change.name.toUpperCase());
            if (this.moves.count >= 2) playSfx("click");
          }
        }
        if (Math.random() < 0.5) this.spawnParticle(this.riderX, this.riderY + 0.1, this.riderZ, (Math.random() - 0.5) * 2, 1.2 + Math.random(), (Math.random() - 0.5) * 2, 0.3, 0.5);
      } else this.angVel *= Math.exp(-clampedDt * 6);
    } else if (!this.airborne && !this.wipedOut && boat.speed > 6 && this.swellAt(this.riderX + Math.sin(boat.yaw) * 1.2, this.riderZ + Math.cos(boat.yaw) * 1.2) - swell > WALL) {
      // A standing wall of water is no ramp
      this.wipedOut = true;
      this.wipeoutTimer = 1.7;
      this.airCombo = 0;
      this.chain.reset();
      sportGoals.failed();
      this.showCallout("ZU STEIL! WIPEOUT!");
    } else if (!this.airborne && !this.wipedOut && this.jumpCooldown <= 0 && swell > 0.6 && this.swellVy < this.climb * 0.3 && (this.climb > 3.4 || (this.climb > 1.2 && (this.loadTimer > 0 || this.wantSpin)))) {
      // Over the crest
      this.waveTakeOff(this.loadTimer > 0 || this.wantSpin);
    } else if (!this.airborne && !this.wipedOut && this.riderY - surfaceY > 0.25 && this.swellVy < -7) {
      // Down the steep side the board drops free
      this.fly(0, 0, false);
      this.waveJump = true;
    } else if (!this.airborne && !this.wipedOut && !waterAround(host.city, this.riderX, this.riderZ, 0.5)) {
      this.wipedOut = true;
      this.wipeoutTimer = 1.7;
      this.chain.reset();
      this.showCallout("LAND! WIPEOUT!");
    } else if (!this.airborne && !this.wipedOut) {
      this.riderY = surfaceY;
      this.loadTimer = Math.max(0, this.loadTimer - clampedDt);
      const lateralSpeed = Math.abs(this.angVel) * this.ropeLength;
      const gap = Math.abs(wake.lateralOffset) - wake.crestOffset;
      const closing = (Math.abs(this.lipGap) - Math.abs(gap)) / clampedDt;
      this.lipIn = closing > 0.5 && gap * this.lipGap > 0 ? Math.abs(gap) / closing : 99;
      this.lipGap = gap;
      const side = Math.sign(gap);
      const overLip = this.lipSide !== 0 && side !== 0 && side !== this.lipSide;
      if (overLip && wake.crestHeight > 0.25 && this.jumpCooldown <= 0) {
        const popped = this.loadTimer > 0 || this.wantSpin;
        // Slowly rolling over the wave keeps the board on the water
        if ((lateralSpeed > 7.5 && Math.abs(steer) > 0.45) || (popped && lateralSpeed > 2)) this.takeOff(wake.crestHeight, popped);
      }
      this.lipSide = side;

      const carveIntensity = Math.min(1, Math.abs(steer) * 0.65 + Math.abs(this.angVel) * 0.85);
      if (carveIntensity > 0.18) {
        const count = carveIntensity > 0.6 ? 2 : 1;
        const sideDir = Math.sign(steer || this.angVel || 1);
        const rx = Math.cos(this.boardYaw);
        const rz = -Math.sin(this.boardYaw);
        const fx = Math.sin(this.boardYaw);
        const fz = Math.cos(this.boardYaw);
        for (let i = 0; i < count; i += 1) {
          this.spawnParticle(
            this.riderX - rx * sideDir * 0.25,
            this.riderY + 0.08,
            this.riderZ - rz * sideDir * 0.25,
            -rx * sideDir * (2.6 + carveIntensity * 3.8) - fx * 2.2 + (Math.random() - 0.5) * 1.1,
            1.4 + carveIntensity * 2.4 + Math.random() * 0.9,
            -rz * sideDir * (2.6 + carveIntensity * 3.8) - fz * 2.2 + (Math.random() - 0.5) * 1.1,
            0.35 + Math.random() * 0.25,
            0.7 + carveIntensity * 0.65,
          );
        }
      }
    } else if (this.airborne) {
      this.airTime += clampedDt;
      // The rope of a cable park pulls upwards, that gives more time in the air
      this.riderVy -= (this.tow ? 13.2 : 15.8) * clampedDt;
      this.riderY += this.riderVy * clampedDt;

      const before = this.spin.halfTurns;
      this.spin.step(clampedDt);
      if (this.spin.halfTurns > before) {
        this.lastTrickLabel = spinLabel(this.spin.halfTurns);
        this.showCallout(this.lastTrickLabel);
      }
      this.flip.step(clampedDt);
      this.trickFlipPitch = -this.flip.angle;
      if (this.activeTrick) {
        this.trickProgress += clampedDt / this.trickDuration;
        const p = Math.min(1, this.trickProgress);
        if (this.activeTrick === "grab") {
          this.trickGrabRoll = Math.sin(p * Math.PI) * 0.4;
        }
        if (this.trickProgress >= 1) {
          this.activeTrick = null;
          this.trickProgress = 0;
          this.trickGrabRoll = 0;
        }
      }

      // A wave is solid from every side: on the way up, too, nobody flies through it
      if (this.riderY <= surfaceY && (this.riderVy <= Math.max(0, this.swellVy) || (swell > 0.6 && this.riderY < surfaceY - 0.3))) {
        this.riderY = surfaceY;
        const impact = Math.min(1, -this.riderVy / 11);
        this.riderVy = 0;
        this.airborne = false;
        this.lipSide = 0;
        if (this.waveJump && this.airTime > 0.5) this.airPoints += 100;
        this.waveJump = false;
        if (carried) this.airPoints += isKicker(touch!.obstacle.kind) ? 0 : 120;
        else this.splashDown(impact);

        const flipped = Math.abs(this.flip.angle) > 0.05;
        const over = judgeFlipLanding(this.flip.angle);
        const back = this.flip.angle > 0;
        const flippedOver = over.turns;
        this.flip.reset();
        this.leftFlip = this.leftSpin = false;
        const spun = Math.abs(this.spin.angle) > 0.05;
        const landing = judgeSpinLanding(this.spin.angle);
        const across = this.shifty;
        // Still across when the water comes: the edge catches
        const caught = !carried && Math.abs(this.turn.angle) > 1.1;
        if (across > 0.25) {
          this.airPoints += Math.round(80 + Math.min(1, across) * 90);
          this.airCombo += 1;
        }
        const onRail = carried && touch !== null && !isKicker(touch.obstacle.kind);
        const relSpin = this.spin.angle % (Math.PI * 2);
        const badLanding =
          (flipped && over.grade === "crash") ||
          (!onRail && spun && landing.grade === "crash");
        if (onRail && !badLanding && Math.abs(Math.sin(relSpin)) > 0.55) {
          this.turn.angle = Math.sign(Math.sin(relSpin)) * (Math.PI / 2);
        }
        this.spin.reset();
        if (flipped && !badLanding) {
          this.airPoints += Math.round((over.turns * 400 + Math.max(0, over.turns - 1) * 200) * (1 + Math.max(0, this.airCombo - 1) * 0.5) * (over.grade === "shaky" ? 0.5 : 1));
          if (over.grade === "shaky") this.angVel *= 0.4;
        }
        if (spun && !badLanding) {
          if (landing.flipped) this.stanceYaw = this.stanceYaw > 0.1 ? 0 : Math.PI;
          this.settleYaw = landing.rest;
          this.airPoints += Math.round(spinPoints(landing.halfTurns) * (1 + Math.max(0, this.airCombo - 1) * 0.5));
          if (landing.grade === "shaky") {
            this.airPoints = Math.round(this.airPoints * 0.5);
            this.angVel *= 0.4;
          }
        }
        if (caught && !badLanding) {
          this.airPoints = Math.round(this.airPoints * 0.5);
          this.angVel *= 0.4;
        }
        this.activeTrick = null;
        this.trickProgress = 0;
        this.trickFlipPitch = 0;
        this.trickGrabRoll = 0;

        if (badLanding) {
          this.wipedOut = true;
          this.wipeoutTimer = 1.7;
          this.airCombo = 0;
          this.airPoints = 0;
          this.chain.reset();
          sportGoals.failed();
          this.splashDown(1);
          this.boatRig?.crew.react("shock", 1.6);
          playSfx("splash");
          this.showCallout("WIPEOUT! SPLASH!");
        } else {
          const airBonus = this.airTime > 0.55 ? Math.round(this.airTime * 100) : 0;
          const basic = this.airPoints + airBonus;
          const big = basic >= 150;
          if (flippedOver > 0) sportGoals.hit(back ? "backflip" : "frontflip", flippedOver);
          if (this.airTime > 0.45) {
            sportGoals.hit("land");
            sportGoals.hit("air", this.airTime);
          }
          if (spun && landing.halfTurns > 0) {
            sportGoals.hit("spin180");
            sportGoals.hit("spin", landing.halfTurns);
            sportGoals.tried(`${landing.halfTurns * 180}°`);
          }
          if (flippedOver > 0) sportGoals.tried((flippedOver > 1 ? "2× " : "") + (back ? "Backflip" : "Frontflip"));
          sportGoals.landed();
          const totalAward = big ? this.chain.land(basic) : basic;
          const times = chainFactor(this.chain.count);
          if (totalAward > 0) {
            this.stylePoints += totalAward;
            sportGoals.points(this.stylePoints);
            sportGoals.hit("chain", this.chain.count);
            if (this.airCombo > 0) this.tricksLanded += this.airCombo;
            this.showCallout(
              this.airCombo > 0
                ? (big && times > 1 ? "KETTE ×" + times.toLocaleString("de-DE") + " · +" : "SAUBER GELANDET · +") + totalAward
                : "SPRUNG · +" + totalAward,
            );
          }
          this.airCombo = 0;
          this.airPoints = 0;
          if (this.airTime > 0.55 || totalAward > 150) this.boatRig?.crew.react("cheer", 1.5 + Math.min(1.5, totalAward / 800));
          playSfx("splash");
        }
      }
    } else {
      this.riderY = WAKE_WATER_Y - 0.18 + swell;
    }

    const targetEdge = this.wipedOut ? 1.15 : Math.max(-0.68, Math.min(0.68, -steer * 0.55 - this.angVel * 0.32));
    this.edgeRoll += (targetEdge - this.edgeRoll) * Math.min(1, clampedDt * 9);
    this.carveYaw = this.wipedOut || this.onDeck ? this.carveYaw * Math.exp(-clampedDt * 11) : steer * 0.34 + this.angVel * 0.25;
    // The right stick turns the board under the feet, in the air and on a box
    const free = !this.wipedOut && this.riderIsLocal() && (this.airborne || this.sliding);
    if (this.sliding && this.riderIsLocal() && !this.wipedOut) {
      this.grindSpin.step(clampedDt, grindStick(steer, this.boardTurn()));
      this.turn.angle = this.grindSpin.angle;
      if (this.grindSpin.take360()) {
        this.slidePoints += 250;
        this.showCallout("360 SLIDE +250");
      }
    } else {
      if (!this.sliding) this.grindSpin.reset();
      this.turn.step(clampedDt, free ? this.boardTurn() : 0);
    }
    if (this.airborne && Math.abs(this.turn.angle) > 0.9) {
      if (this.shifty <= 0.25 && this.shifty + clampedDt > 0.25) this.showCallout("SHIFTY");
      this.shifty += clampedDt;
    }
  }

  /** A chain has ended: remember the best one. */
  private checkRecord(points: number): void {
    if (points <= this.bestChain || this.crew.role !== "rider") return;
    this.bestChain = points;
    localStorage.setItem(CHAIN_KEY, String(points));
    this.showCallout("NEUE BESTE KETTE: " + points.toLocaleString("de-DE") + " PUNKTE!");
  }

  /** Call out the next obstacle in time to cut over to its side. */
  private announce(yaw: number): void {
    if (this.airborne || this.onDeck || this.crew.role !== "rider") return;
    const [a, b] = [this.course, this.host?.park?.()].map((course) => course?.next(this.riderX, this.riderZ, yaw) ?? null);
    const next = a && b ? (a.dist < b.dist ? a : b) : a ?? b;
    if (!next || next.obstacle === this.announced || next.dist > 48) return;
    this.announced = next.obstacle;
    this.showCallout(WAKE_SHAPES[next.obstacle.kind].name.toUpperCase() + " " + (next.obstacle.side > 0 ? "RECHTS" : "LINKS"));
  }

  /** Place board, body, handle, rope and camera from the current ride state. */
  private poseRider(boat: WakeBoatState, clampedDt: number, steer: number): void {
    if (!this.riderRig) return;
    const wake = this.wakeTrail!.sampleAt(this.riderX, this.riderZ, boat);
    const toBoatYaw = Math.atan2(boat.x - this.riderX, boat.z - this.riderZ);
    this.boardYaw = toBoatYaw + this.carveYaw;

    this.riderRig.root.position.set(this.riderX, this.riderY, this.riderZ);
    this.riderRig.root.rotation.set(0, this.boardYaw, 0);
    this.settleYaw *= Math.exp(-clampedDt * 9);
    const turned = this.stanceYaw + this.settleYaw + this.spin.angle + this.turn.angle;
    const facing = Math.cos(turned);
    const roll = (this.edgeRoll + this.trickGrabRoll) * facing;
    // The board always lies on the water: nose and tail are laid on the wave, never into it
    const wt0 = this.wakeTrail!;
    const heightAt = (x: number, z: number): number => Math.max(this.dockY, WAKE_WATER_Y + this.swellAt(x, z) + Math.max(wt0.sampleAt(x, z, boat).height, this.contactAt(x, z)?.height ?? -9));
    const rest = restBoard(heightAt, this.riderX, this.riderZ, this.boardYaw, WAKE_BOARD_HALF);
    if (this.airborne) {
      // Nose a little up, then parallel to the water just before touching down
      const near = this.riderVy < 0 ? 1 - Math.min(1, Math.max(0, this.riderY - rest.y) / 1.6) : 0;
      const free = Math.max(-0.26, Math.min(0.1, -0.1 - this.riderVy * 0.012));
      this.layPitch += (free + (rest.pitch - 0.05 - free) * near - this.layPitch) * Math.min(1, clampedDt * (5 + near * 16));
    } else {
      // The faster, the more the nose planes free of the water
      const plane = -0.05 - Math.min(0.08, boat.speed * 0.004);
      this.layPitch += (rest.pitch + plane - this.layPitch) * Math.min(1, clampedDt * 16);
      this.floatY += (rest.y - this.riderY - this.floatY) * Math.min(1, clampedDt * 18);
    }
    if (this.airborne || this.wipedOut) this.floatY *= Math.exp(-clampedDt * 9);
    const pitch = this.trickFlipPitch + this.layPitch;
    if (!this.wipedOut) {
      const lift = this.riderY + this.floatY;
      const drop = Math.sin(this.layPitch) * WAKE_BOARD_HALF;
      const fx = Math.sin(this.boardYaw) * WAKE_BOARD_HALF;
      const fz = Math.cos(this.boardYaw) * WAKE_BOARD_HALF;
      const dip = this.airborne && this.trickFlipPitch !== 0 ? 0 : Math.max(0, heightAt(this.riderX + fx, this.riderZ + fz) - (lift - drop), heightAt(this.riderX - fx, this.riderZ - fz) - (lift + drop));
      this.riderRig.root.position.y = lift + Math.min(0.8, dip) + Math.abs(Math.sin(roll)) * 0.12;
    }
    // On a box the weight goes onto nose or tail: pressed when straight, slid on it when across
    const press = this.sliding && this.riderIsLocal() ? this.leanInput().y : 0;
    this.weight += (press - this.weight) * Math.min(1, clampedDt * 10);
    const slid = this.weight * 0.42 * Math.sin(turned);
    this.riderRig.boardPivot.position.set(-slid, Math.abs(this.weight) * 0.1 * Math.abs(Math.cos(turned)), 0);
    this.riderRig.boardPivot.rotation.set(pitch + this.weight * 0.2 * Math.abs(Math.cos(turned)), turned, roll);
    this.riderRig.avatar.visible = this.camMode === "3p" || !this.riderIsLocal();
    this.riderRig.root.updateMatrixWorld(true);

    // Handle: between chest and boat, in avatar space. In a fast spin it stays close to the belly.
    const rig = this.riderRig;
    const toBoat = rig.avatar.worldToLocal(this.tmpA.copy(boat.towerWorld));
    toBoat.y -= 0.95;
    toBoat.normalize();
    const pull = Math.max(0, 1 - Math.min(1, Math.abs(this.spin.rate) / 5)) * (this.trickFlipPitch !== 0 ? 0.35 : 1);
    this.handlePos.set(0.05 + toBoat.x * 0.3 * pull, 0.9 + toBoat.y * 0.16 * pull, 0.24 + Math.max(-0.02, toBoat.z) * 0.14 * pull);
    rig.animator.update(clampedDt, {
      mode: this.wipedOut ? "crash" : "ride",
      boardY: this.riderY,
      aheadRise: this.airborne ? 0 : Math.max(this.loadTimer > 0 ? 0.55 : 0, wake.crestFactor * wake.crestHeight * 0.6),
      lean: (-this.edgeRoll / 0.68) * facing,
      roll,
      speed: Math.min(1, boat.speed / 22),
      airborne: this.airborne,
      airTime: this.airTime,
      vy: this.riderVy,
      spinRate: this.airborne ? this.spin.rate : 0,
      flip: this.riderIsLocal() ? (this.flip.active ? Math.max(0.01, this.flip.part) : 0) : this.activeTrick === "backflip" ? Math.max(0.01, this.trickProgress) : 0,
      grab: this.activeTrick === "grab" ? "indy" : "none",
      handle: this.handlePos,
      switchStance: this.stanceYaw > 0.1,
      across: this.riderIsLocal() ? this.turn.angle : 0,
      grinding: this.sliding,
    });
    // Bar and rope follow the hands
    rig.handleGroup.position.copy(this.handlePos).multiplyScalar(rig.avatar.scale.x).applyQuaternion(rig.avatar.quaternion).add(rig.avatar.position);
    rig.handleGroup.lookAt(boat.towerWorld);
    rig.handleGroup.updateMatrixWorld(true);
    rig.handleAnchor.getWorldPosition(this.tmpA);
    this.updateRopeMesh(boat.towerWorld, this.tmpA);

    const wt = this.wakeTrail!;
    this.boardTrail?.update(clampedDt, this.riderX, this.riderZ, !this.airborne && !this.wipedOut && !this.onDeck && boat.speed > 3, Math.min(1, Math.abs(this.edgeRoll) / 0.6), (x, z) => WAKE_WATER_Y + this.swellAt(x, z) + wt.sampleAt(x, z, boat).height);
    this.boatRig!.root.updateMatrixWorld(true);
    this.boatRig!.crew.update(clampedDt, this.riderRig.root.position, this.airborne && this.airTime > 0.15);
    if (this.host) this.mist?.update(clampedDt, this.host.camera);
    this.stepParticles(clampedDt);
    if (this.crew.role === "watch") return;
    this.updateCamera(boat, clampedDt);
    this.updateHud(boat, clampedDt);
    updateWakeboardAudio({
      speed: Math.min(1, boat.speed / 22),
      carve: this.airborne ? 0 : Math.min(1, Math.abs(steer) * 0.5 + Math.abs(this.angVel) * 0.9),
      airborne: this.airborne,
    });
  }

  private readonly towCard = new JetTowCard();
  private jetWait = 0;
  /** Way still to go after a change of the boat: the board glides over instead of jumping. */
  private readonly glide = { x: 0, z: 0 };

  /** The jetski on the other end of the rope, if it is no boat. */
  private get jet(): JetBoatController | null { return this.boatController instanceof JetBoatController ? this.boatController : null; }

  private toBoat(next: WakeBoatController): void {
    const { riderX, riderZ } = this;
    this.boatController = next;
    const jet = next instanceof JetBoatController;
    if (this.boatRig) this.boatRig.root.visible = !jet;
    this.glide.x = this.glide.z = 0;
    this.syncRiderWorldFromRope(next.state, 0);
    this.glide.x = riderX - this.riderX;
    this.glide.z = riderZ - this.riderZ;
    this.syncRiderWorldFromRope(next.state, 0);
  }

  private hangOn(id: string, from: WakeBoatPose): void {
    this.toBoat(new JetBoatController(id, (who) => this.host?.jets?.at(who) ?? null, from));
  }

  /** Back to the own boat: it comes alongside and takes the rope. */
  private leaveJet(text: string): void {
    const host = this.host;
    const jet = this.jet;
    if (!host || !jet) return;
    this.jetWait = 1.5;
    this.towCard.hide();
    const { x, z, yaw, speed } = jet.state;
    this.toBoat(this.makeBoatController(host, { x: x + Math.cos(yaw) * 5, z: z - Math.sin(yaw) * 5, yaw, speed: Math.max(8, speed), turnRate: 0 }));
    if (text) this.showCallout(text);
  }

  private offerJet(dt: number): void {
    const { jet } = this;
    const jets = this.host?.jets;
    if (!jets || this.crew.role !== "rider" || this.crew.driver !== null) return;
    if (jet) {
      if (jet.lost) return this.leaveJet("DEIN BOOT IST WIEDER DA");
      return this.towCard.show("on", "", false, () => this.leaveJet("LEINE LOS! DEIN BOOT ÜBERNIMMT"));
    }
    if ((this.jetWait -= dt) > 0) return;
    this.jetWait = 0.3;
    const near = this.wipedOut ? null : jets.near(this.riderX, this.riderZ) ?? jets.near(this.boatController!.state.x, this.boatController!.state.z);
    this.towCard.show(near ? "offer" : "", near?.name ?? "", false, () => this.takeJet());
  }

  /** Over to the rope of the friend whose jetski is next to us. */
  private takeJet(): boolean {
    const jets = this.host?.jets;
    const boat = this.boatController?.state;
    if (!jets || !boat || this.jet || this.tow || this.airborne || this.crew.role !== "rider" || this.crew.driver !== null) return false;
    const near = jets.near(this.riderX, this.riderZ) ?? jets.near(boat.x, boat.z);
    if (!near) return false;
    this.hangOn(near.id, { x: near.x, z: near.z, yaw: near.yaw, speed: near.speed, turnRate: 0 });
    this.showCallout("FESTHALTEN! " + near.name.toUpperCase() + " ZIEHT DICH");
    return true;
  }

  private syncRiderWorldFromRope(boat: { x: number; z: number; yaw: number }, dt: number): void {
    const { glide } = this;
    glide.x *= Math.exp(-dt * 2.6);
    glide.z *= Math.exp(-dt * 2.6);
    const trailAngle = boat.yaw + this.ropeAngle;
    this.riderX = boat.x - Math.sin(trailAngle) * this.ropeLength + glide.x;
    this.riderZ = boat.z - Math.cos(trailAngle) * this.ropeLength + glide.z;
  }

  private updateRopeMesh(towerPos: THREE.Vector3, handlePos: THREE.Vector3): void {
    const segCount = this.ropeSegments.length;
    if (segCount === 0) return;
    const sag = (this.airborne ? 0.18 : 0.08) + this.slack * 0.75;
    let prevX = towerPos.x;
    let prevY = towerPos.y;
    let prevZ = towerPos.z;

    for (let i = 0; i < segCount; i += 1) {
      const t = (i + 1) / segCount;
      const arc = Math.sin(t * Math.PI) * sag;
      const nx = towerPos.x + (handlePos.x - towerPos.x) * t;
      const ny = towerPos.y + (handlePos.y - towerPos.y) * t - arc;
      const nz = towerPos.z + (handlePos.z - towerPos.z) * t;

      this.tmpB.set(prevX, prevY, prevZ);
      this.tmpDir.set(nx - prevX, ny - prevY, nz - prevZ);
      const len = Math.max(0.001, this.tmpDir.length());
      this.tmpMid.set((prevX + nx) * 0.5, (prevY + ny) * 0.5, (prevZ + nz) * 0.5);

      const seg = this.ropeSegments[i]!;
      seg.position.copy(this.tmpMid);
      seg.scale.set(1, len, 1);
      seg.quaternion.setFromUnitVectors(this.upVec, this.tmpDir.divideScalar(len));

      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }
  }

  private snapCamera(boat: { x: number; y: number; z: number; yaw: number }): void {
    const host = this.host;
    if (!host) return;
    const desired = this.wantedCamera(boat);
    this.camPos.copy(desired.pos);
    this.camLook.copy(desired.look);
    host.camera.position.copy(this.camPos);
    host.camera.lookAt(this.camLook);
    this.applyFov(1);
  }

  /** Default view plus what the player set by wheel, pinch, drag or buttons. */
  private wantedCamera(boat: { x: number; y: number; z: number; yaw: number }): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const view = this.computeCameraTargets(boat);
    if (this.camMode === "1p") return view;
    const lift = this.crew.role === "driver" ? this.hull.lift : 0;
    view.pos.y += lift * 0.7;
    view.look.y += lift * 0.7;
    if (this.crew.role === "driver") this.camPivot.set(boat.x, WAKE_WATER_Y + 1.2, boat.z);
    else this.camPivot.set(this.riderX, WAKE_WATER_Y + 1.2 + (this.riderY - WAKE_WATER_Y) * 0.45, this.riderZ);
    this.rideCam.apply(view.pos, view.look, this.camPivot, WAKE_WATER_Y + 1.1);
    view.pos.y = Math.max(view.pos.y, WAKE_WATER_Y + this.swellAt(view.pos.x, view.pos.z) + 1.8);
    return view;
  }

  private computeCameraTargets(boat: { x: number; y: number; z: number; yaw: number }): {
    pos: THREE.Vector3;
    look: THREE.Vector3;
  } {
    if (this.crew.role === "driver") {
      const fx = Math.sin(boat.yaw);
      const fz = Math.cos(boat.yaw);
      if (this.camMode === "1p") {
        // At the helm, looking over the bow
        return {
          pos: new THREE.Vector3(boat.x - fx * 0.05 + fz * 0.46, boat.y + 2.05, boat.z - fz * 0.05 - fx * 0.46),
          look: new THREE.Vector3(boat.x + fx * 14, WAKE_WATER_Y + 0.9, boat.z + fz * 14),
        };
      }
      // Behind the rider, so boat and rope stay in view
      return {
        pos: new THREE.Vector3(boat.x - fx * 26, WAKE_WATER_Y + 9.2, boat.z - fz * 26),
        look: new THREE.Vector3(boat.x + fx * 3, WAKE_WATER_Y + 1.2, boat.z + fz * 3),
      };
    }
    const toBoatX = boat.x - this.riderX;
    const toBoatZ = boat.z - this.riderZ;
    const dist = Math.max(0.001, Math.hypot(toBoatX, toBoatZ));
    const dirX = toBoatX / dist;
    const dirZ = toBoatZ / dist;
    // A phone held upright shows little to the sides: stand further back
    const wide = 1 + Math.max(0, Math.min(0.55, (1.1 - (this.host?.camera.aspect ?? 1.6)) * 0.9));

    if (this.camMode === "1p") {
      const pos = new THREE.Vector3(
        this.riderX - dirX * 0.75,
        this.riderY + 1.68,
        this.riderZ - dirZ * 0.75,
      );
      const look = new THREE.Vector3(
        boat.x,
        boat.y + 1.25 + (this.airborne ? 0.35 : 0),
        boat.z,
      );
      return { pos, look };
    }

    const pos = new THREE.Vector3(
      this.riderX - dirX * 11.2 * wide,
      Math.max(WAKE_WATER_Y + 3.4, this.riderY * 0.55 + 4.6 * wide),
      this.riderZ - dirZ * 11.2 * wide,
    );
    const look = new THREE.Vector3(
      this.riderX + dirX * 6.8,
      WAKE_WATER_Y + 1.35 + (this.riderY - WAKE_WATER_Y) * 0.38,
      this.riderZ + dirZ * 6.8,
    );
    return { pos, look };
  }

  private updateCamera(boat: { x: number; y: number; z: number; yaw: number }, dt: number): void {
    const host = this.host;
    if (!host) return;
    const desired = this.wantedCamera(boat);
    const posLerp = Math.min(1, dt * (this.camMode === "1p" ? 18 : this.tow ? 13 : 7.5));
    const lookLerp = Math.min(1, dt * (this.camMode === "1p" ? 18 : this.tow ? 14 : 9.5));
    this.camPos.lerp(desired.pos, posLerp);
    this.camLook.lerp(desired.look, lookLerp);
    // Never under a wave
    this.camPos.y = Math.max(this.camPos.y, WAKE_WATER_Y + this.swellAt(this.camPos.x, this.camPos.z) + 0.7);
    host.camera.position.copy(this.camPos);
    host.camera.lookAt(this.camLook);
    if (this.camMode === "1p" && this.crew.role !== "driver") {
      const up = this.airborne && !this.wipedOut;
      this.eyes.apply(host.camera, dt, this.camPivot.set(this.riderX, this.riderY + 0.95, this.riderZ), this.boardYaw, { turn: up ? this.spin.angle : 0, flip: up ? this.trickFlipPitch : 0, roll: this.edgeRoll * 0.3 });
    } else this.eyes.reset();
    this.applyFov(Math.min(1, dt * 8));
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    scale: number,
  ): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push({ x, y, z, vx, vy, vz, age: 0, life, scale });
  }

  private spawnSprayBurst(x: number, y: number, z: number, count: number, speed: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.35 + Math.random() * 0.65) * speed;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.5,
        y,
        z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * r,
        1.6 + Math.random() * speed * 0.85,
        Math.sin(a) * r,
        0.45 + Math.random() * 0.35,
        0.85 + Math.random() * 0.75,
      );
    }
  }

  /** Board hits the water: ring of drops to all sides, tall jet in the middle, mist, and a wash forward. */
  private splashDown(impact: number): void {
    const boat = this.boatController?.state;
    const fx = boat ? Math.sin(boat.yaw) * boat.speed * 0.45 : 0;
    const fz = boat ? Math.cos(boat.yaw) * boat.speed * 0.45 : 0;
    const y = WAKE_WATER_Y + 0.12 + this.swellAt(this.riderX, this.riderZ);
    const ring = Math.round(16 + impact * 46);
    for (let i = 0; i < ring; i += 1) {
      const a = (i / ring) * Math.PI * 2 + Math.random() * 0.2;
      const out = 1.8 + impact * 3.6 + Math.random() * 1.6;
      this.spawnParticle(
        this.riderX + Math.cos(a) * 0.35, y, this.riderZ + Math.sin(a) * 0.55,
        fx + Math.cos(a) * out, 2 + impact * 3.4 + Math.random() * 1.6, fz + Math.sin(a) * out,
        0.5 + Math.random() * 0.5, 0.6 + Math.random() * 0.9,
      );
    }
    const jet = Math.round(6 + impact * 22);
    for (let i = 0; i < jet; i += 1) {
      this.spawnParticle(
        this.riderX + (Math.random() - 0.5) * 0.4, y, this.riderZ + (Math.random() - 0.5) * 0.4,
        fx * 1.1 + (Math.random() - 0.5) * 2, 3.4 + impact * 4.6 * Math.random(), fz * 1.1 + (Math.random() - 0.5) * 2,
        0.7 + Math.random() * 0.4, 0.8 + Math.random() * 1.1,
      );
    }
    this.mist?.burst(this.riderX, y + 0.1, this.riderZ, fx * 1.4, fz * 1.4, Math.round(5 + impact * 14), 1.6 + impact * 2.4);
  }

  private stepParticles(dt: number): void {
    if (!this.sprayMesh) return;
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    const cam = this.host?.camera;
    if (cam) this.dropFwd.set(0, 0, 1).applyQuaternion(cam.quaternion);
    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p) {
        this.dummy.scale.setScalar(0.0001);
        this.dummy.position.set(0, -50, 0);
      } else {
        const t = p.age / p.life;
        const s = p.scale * (1 - t * 0.75);
        this.dummy.position.set(p.x, Math.max(WAKE_WATER_Y, p.y), p.z);
        // Billboard whose long side follows the speed as seen from the camera
        const v = Math.hypot(p.vx, p.vy, p.vz);
        this.dropUp.set(p.vx, p.vy, p.vz).addScaledVector(this.dropFwd, -(p.vx * this.dropFwd.x + p.vy * this.dropFwd.y + p.vz * this.dropFwd.z));
        if (this.dropUp.lengthSq() < 0.01) this.dropUp.set(0, 1, 0);
        this.dropUp.normalize();
        this.dropRight.crossVectors(this.dropUp, this.dropFwd).normalize();
        this.dummy.quaternion.setFromRotationMatrix(this.dropBasis.makeBasis(this.dropRight, this.dropUp, this.dropFwd));
        this.dummy.scale.set(Math.max(0.01, s * 0.8), Math.max(0.01, s * (0.9 + v * 0.13)), 1);
      }
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
  }

  private showCallout(text: string): void {
    if (!this.calloutEl) return;
    this.calloutEl.textContent = text;
    this.calloutEl.classList.add("show");
    this.calloutTimer = 1.9;
  }

  private updateHud(boat: { speed: number }, dt: number): void {
    if (this.scoreEl) this.scoreEl.textContent = this.stylePoints + " Pkt";
    if (this.speedEl) this.speedEl.textContent = (this.tow ? Math.round((this.phase === "ride" ? this.rideSpeed : boat.speed) * 2.15) : Math.round(boat.speed * 2.15)) + " km/h";
    if (this.airBadgeEl) {
      this.airBadgeEl.textContent = this.tow && this.phase !== "ride" ? { dock: "AM START", splash: "PLATSCH", glide: "GLEITET", swim: "IM WASSER" }[this.phase] : this.wipedOut ? "WIPEOUT" : this.sliding ? (this.moves.name || "Slide").toUpperCase() : this.chain.count > 1 ? "KETTE ×" + chainFactor(this.chain.count).toLocaleString("de-DE") : this.airborne ? "AIRTIME!" : "WAKE";
      this.airBadgeEl.classList.toggle("air", this.airborne);
      this.hud?.classList.toggle("wb-in-air", this.airborne);
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.calloutEl) {
        this.calloutEl.classList.remove("show");
      }
    }
  }

  private mountHud(): void {
    this.unmountHud();
    const hud = document.createElement("div");
    hud.id = "wakeboard-hud";
    hud.className = "wakeboard-hud";
    const camLabel = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
    hud.innerHTML = [
      '<div class="wb-top">',
      '  <div class="wb-badge">',
      '    <span class="wb-title">' + (this.crew.role === "driver" ? "AM STEUER" : "WAKEBOARD") + '</span>',
      '    <span class="wb-stat wb-score" data-role="score">0 Pkt</span>',
      '    <span class="wb-stat" data-role="speed">35 km/h</span>',
      '    <span class="wb-chip" data-role="air">WAKE</span>',
      '    <span class="wb-stat wb-crew" data-role="crew"></span>',
      '  </div>',
      '  <div class="wb-actions">',
      '    <span class="wb-zoom" role="group" aria-label="Kameraabstand">',
      '      <button type="button" class="wb-btn" data-act="near" aria-label="Kamera näher">−</button>',
      '      <button type="button" class="wb-btn" data-act="camreset" aria-label="Kamera zurücksetzen">Kamera</button>',
      '      <button type="button" class="wb-btn" data-act="far" aria-label="Kamera weiter weg">+</button>',
      '    </span>',
      this.tow
        ? '    <button type="button" class="wb-btn" data-act="letgo">Loslassen</button>'
        : '    <button type="button" class="wb-btn" data-act="role"></button>',
      '    <button type="button" class="wb-btn" data-act="cam" aria-label="Kamera wechseln">' + rideButtonInner("camera", camLabel) + "</button>",
      '    <button type="button" class="wb-btn wb-btn-exit" data-act="exit" aria-label="Beenden">' + rideButtonInner("exit", "Beenden") + "</button>",
      '  </div>',
      '</div>',
      '<div class="wb-callout" data-role="callout" aria-live="polite"></div>',
      this.tow ? '<div class="wb-swim" data-role="swim" hidden><p>Schwimm zum Steg zurück, oder:</p><button type="button" class="wb-btn" data-act="dock">Zum Start</button></div>' : "",
      this.crew.role === "driver"
        ? '<div class="sk-keys"><span><kbd>A D</kbd> lenken</span><span><kbd>W S</kbd> Gas</span><span><kbd>T</kbd> tauschen</span><span><kbd>C</kbd> Sicht</span></div>'
        : '<div class="sk-keys"><span><kbd>A D</kbd> lenken</span><span><kbd>Leertaste</kbd> Ollie</span><span><kbd>N</kbd> Nollie</span><span>in der Luft:</span><span><kbd>A D</kbd> Spin</span><span><kbd>W S</kbd> Salto</span><span><kbd>J L</kbd> Brett querstellen</span><span><kbd>E</kbd> Grab</span>' + (this.tow ? "<span><kbd>X</kbd> loslassen</span>" : "") + "</div>",
      '<div class="sk-pads">',
      this.crew.role === "driver"
        ? '  <div class="sk-stick" data-role="ride" aria-label="Boot lenken, Gas und Bremse"><i></i><span class="t">Gas</span><span class="b">Bremse</span></div>'
        : '  <div class="sk-stick" data-role="ride" aria-label="Lenken, in der Luft Spin und Salto"><i></i><span class="t">Vor</span><span class="b">Zurück</span></div>'
          + '<div class="sk-right"><div class="sk-holds"><button type="button" class="sk-hold" data-act="grab">Grab</button></div>'
          + '<div class="sk-stick sk-tricks" data-role="board" aria-label="Das Brett: runter und hoch schnippen für Ollie, zur Seite querstellen"><i></i><span class="t">Ollie</span><span class="l">Quer</span><span class="r">Quer</span><span class="b">Knie</span></div></div>',
      '</div>',
    ].join("");
    document.body.appendChild(hud);
    if (this.crew.role === "rider") sportGoals.begin("wake", (design) => this.riderRig && wearBoard(this.riderRig.root, design));
    this.hud = hud;
    this.scoreEl = hud.querySelector('[data-role="score"]');
    this.speedEl = hud.querySelector('[data-role="speed"]');
    this.airBadgeEl = hud.querySelector('[data-role="air"]');
    this.calloutEl = hud.querySelector('[data-role="callout"]');
    this.camBtnEl = hud.querySelector('[data-act="cam"]');

    this.roleBtnEl = hud.querySelector('[data-act="role"]');
    this.crewEl = hud.querySelector('[data-role="crew"]');
    this.roleBtnEl?.addEventListener("click", () => this.requestSwap());
    this.updateCrewHud();
    this.swimEl = hud.querySelector('[data-role="swim"]');
    hud.querySelector('[data-act="letgo"]')?.addEventListener("click", () => this.letGo());
    hud.querySelector('[data-act="dock"]')?.addEventListener("click", () => this.toDock());
    hud.querySelector('[data-act="exit"]')?.addEventListener("click", () => this.stop(true));
    hud.querySelector('[data-act="cam"]')?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector('[data-act="near"]')?.addEventListener("click", () => this.zoomCamera(1 / 1.22));
    hud.querySelector('[data-act="far"]')?.addEventListener("click", () => this.zoomCamera(1.22));
    hud.querySelector('[data-act="camreset"]')?.addEventListener("click", () => this.resetCamera());
    this.rideCam.attach();
    hud.querySelector('[data-act="grab"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerTrick("grab");
    });
    this.ride = new PadStick(hud.querySelector<HTMLElement>('[data-role="ride"]')!, () => {
      this.stickX = this.ride?.x ?? 0;
      this.stickY = this.ride?.y ?? 0;
    });
    const board = hud.querySelector<HTMLElement>('[data-role="board"]');
    this.right = board && new PadStick(board, () => {
      const { x, y } = this.right ?? { x: 0, y: 0 };
      if (x === 0 && y === 0) return this.board.reset();
      const pop = this.board.move(x, y, performance.now() / 1000);
      if (pop) this.ollie(pop.power, pop.nollie);
    });
  }

  /** Alone: switch at once. In coop: ask the partner. */
  requestSwap(): void {
    if (!this.active || this.tow || this.crew.role === "watch") return;
    if (this.host?.onSwap?.()) return;
    this.setCrew({ role: this.crew.role === "driver" ? "rider" : "driver", driver: null, rider: null });
  }

  private updateCrewHud(): void {
    const c = this.crew;
    const partner = c.role === "driver" ? c.rider : c.driver;
    if (this.crewEl && this.tow) this.crewEl.textContent = this.phase === "ride" ? `Runde ${this.tow.laps}` : this.host?.cable?.mate ? `Mit ${this.host.cable.mate.name}` : "";
    else if (this.crewEl) this.crewEl.textContent = (c.role === "driver" ? "Am Seil: " : "Boot: ") + (partner ?? "Computer");
    if (this.roleBtnEl) {
      this.roleBtnEl.textContent = partner
        ? c.swap === "in" ? "Tausch annehmen" : c.swap === "out" ? "Angefragt …" : "Rollen tauschen"
        : c.role === "driver" ? "Selbst aufs Board" : "Boot fahren";
      this.roleBtnEl.classList.toggle("wb-ask", c.swap === "in");
    }
  }

  private unmountHud(): void {
    sportGoals.end();
    this.rideCam.detach();
    this.hud?.remove();
    this.hud = null;
    this.scoreEl = null;
    this.speedEl = null;
    this.airBadgeEl = null;
    this.calloutEl = null;
    this.camBtnEl = null;
    this.roleBtnEl = null;
    this.crewEl = null;
    this.ride = this.right = null;
    this.stickX = this.stickY = 0;
    this.board.reset();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.code === "Escape") {
      e.preventDefault();
      this.stop(true);
      return;
    }
    if (e.code === "KeyC") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (e.code === "NumpadAdd" || e.code === "NumpadSubtract" || e.key === "+" || e.key === "-") {
      e.preventDefault();
      this.zoomCamera(e.key === "-" || e.code === "NumpadSubtract" ? 1 / 1.12 : 1.12);
      return;
    }
    if (this.tow && (e.code === "KeyX" || e.code === "Enter")) {
      e.preventDefault();
      if (e.code === "KeyX") this.letGo();
      else if (this.phase === "swim") this.toDock();
      return;
    }
    if (e.code === "KeyT") {
      e.preventDefault();
      if (!e.repeat) this.requestSwap();
      return;
    }
    if (e.code === "Space" || e.code === "KeyN") {
      e.preventDefault();
      if (!e.repeat) this.triggerJump(e.code === "KeyN");
      return;
    }
    if (e.code === "KeyQ" || e.code === "Digit1") {
      e.preventDefault();
      if (!e.repeat) this.setSpinHeld(true);
      return;
    }
    if (e.code === "KeyE" || e.code === "Digit2") {
      e.preventDefault();
      this.triggerTrick("grab");
      return;
    }
    if (e.code === "KeyX" && this.jet) {
      e.preventDefault();
      return this.leaveJet("LEINE LOS! DEIN BOOT ÜBERNIMMT");
    }
    if (e.code === "KeyF" || e.code === "Digit3") {
      e.preventDefault();
      if (e.code === "KeyF" && !e.repeat && this.takeJet()) return;
      if (!e.repeat && this.riderIsLocal() && !this.wipedOut) {
        if (this.airborne) this.startFlip(1, false);
        else this.trickNeedsAir();
      }
      return;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === "KeyQ" || e.code === "Digit1") this.setSpinHeld(false);
    if (e.code === "KeyF" || e.code === "Digit3") this.flip.release();
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.setSpinHeld(false);
  };
}
