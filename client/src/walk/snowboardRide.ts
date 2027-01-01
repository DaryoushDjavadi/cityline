/** 0.207: Interactive 3D Snowboard Mode (1P & 3P) — authentic downhill carving, snow spray, Funpark Kickers/Rails/Boxes/Pipes, Tricks & Combos, optional skippable Sessellift ride, WebAudio & Multiplayer pose broadcast. */

import { snowUnder } from "./winterSnow.ts";
import { sportGoals } from "./sportGoals.ts";
import { wearBoard } from "./boardStyles.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { uploadUsed } from "../render/instanceUpload.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { RideMarker } from "../render/rideMarker.ts";
import { EyeCam, eyeRoll } from "./eyeCam.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import {
  CELL_SIZE,
  ServiceKind,
  collectFunparkObstacles,
  wakeStreetTop,
  wakeStreetGrinds,
  nextGrind,
  LIFT_MODELS,
  computeSkiRunRoute,
  liftRuns,
  liftModelOf,
  pisteDownYaw,
  pisteNear,
  pistePoint,
  RUN_BOARDS,
  runBoards,
  cellsWith,
  type LiftModel,
  formatSnowDepth,
  activeSnowCannonSprays,
  cellIndex,
  cellToWorld,
  inBounds,
  isWater,
  worldToCell,
  type SnowCannonSpray,
  sampleLiveTerrainHeight,
  snowVisualLiftAt,
  LIFT_PLAYER_SEATS,
  LIFT_DRAG,
  LIFT_TRAM,
  freeLiftSeat,
  liftChairToJoin, liftLabel, liftTransfers, type LiftTransfer,
  onSameChair,
  type LiftSeat,
  type CityState,
  type FunparkObstacle,
  SNOW_KITS,
  type SkiRunRoute,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { SNOW_RIDER_SCALE, addWinterGearToRig, makeWinterAvatarConfig, snowRider, standOnKit } from "../render/skiResortLayer.ts";
import { kitIndex, myKit, pickKit } from "./snowKit.ts";
import { GROOMER_SIZE, groomerSpot } from "../render/skiPiste.ts";
import { LIFT_ROPE_ABOVE, RopeLine, TRAM_FLOOR_DROP, liftPaint, playerChair, playerDragBar, playerSeat } from "../render/skiLiftModels.ts";
import { RiderAnimator, seatOnLift } from "../render/riderRig.ts";
import { SnowTrack, builtKickers, buildSnowGates, buildSnowJumps, passGate, planSnowGates, planSnowJumps, restBoard, snowJumpHeight, type SnowGate, type SnowJump } from "./snowTerrain.ts";
import { builtPipes, dropIn, enterPipe, pipeAt, pipeFace, pipeHeight, pipePose, stepPipe, type PipeRide } from "./snowPipe.ts";
import { BoardFlip, BoardSpin, judgeFlipLanding, judgeSpinLanding, spinLabel, spinPoints } from "./boardSpin.ts";
import { RideViews } from "./rideViews.ts";
import { BoardStick, BoardTurn, GrindMoves, GrindSpin, grindName, grindStick } from "./boardStick.ts";
import { PadStick } from "./padStick.ts";
import { PowderCloud, splashLensSnow } from "./powder.ts";
import { SnowTow, type TowFriend } from "./snowTow.ts";
import type { TowGoal } from "./snowTowPhysics.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { loopSound, playSfx, playSound, updateSnowboardAudio } from "../audio/sfx.ts";


/** Views while riding down. */
type BoardView = "hinten" | "weit" | "oben" | "helm";
const HEAD_LIMITS = { zoomMin: 0.5, zoomMax: 1.35, liftMin: -1.25, liftMax: 0.9 };
/** Views on the chairlift, all of them can be turned and zoomed. */
type LiftView = "neben" | "sitz" | "vorn" | "hinten" | "oben" | "hang";

export type SnowboardTrickKind = "spin360" | "grab" | "backflip";
export type SnowboardCamMode = "3p" | "1p";

export interface SnowboardRideState {
  active: boolean;
  ridingLift: boolean;
  camMode: SnowboardCamMode;
  view: string;
  speedKmh: number;
  snowDepthCm: number;
  airborne: boolean;
  grinding: boolean;
  score: number;
  combo: number;
  activeTrick: string;
  tricksLanded: number;
  grindsDone: number;
  x: number;
  y: number;
  z: number;
}

export interface SnowboardStartOpts {
  avatar?: AvatarConfig;
  playerName?: string;
  playerId?: string;
  /** Metres beside the middle of the run at the start: friends do not stand in each other. */
  aside?: number;
  /** Start here on the mountain instead of at the top station. */
  startAt?: { x: number; z: number };
  rideLift?: boolean;
  /** Board the lift at this mid station instead of the valley. */
  boardAt?: { x: number; z: number };
  /** Which run of the lift, 0 = the first. */
  run?: number;
  /** Friends sitting on a lift right now. */
  liftSeats?: () => LiftSeat[];
  /** Get on another lift that starts right here. */
  onTransfer?: (to: LiftTransfer) => void;
  treat?: SkiTreat | null;
  /** The snowmobile of a friend within reach. */
  towBy?: (x: number, z: number, reach: number) => TowFriend | null;
  onPose?: (pose: SnowboardPosePayload) => void;
  /** The rider stepped off the board here; without it the mode just ends. */
  onDismount?: (x: number, z: number, yaw: number, swam?: boolean) => void;
  onStop?: () => void;
}

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  spark: boolean;
  dirt?: boolean;
}

/** No ride up takes longer; "Direkt zum Gipfel" is always there. */
const LIFT_LONGEST_SEC = 60;

/** From the ski bar: helps on the next run. */
export type SkiTreat = "kakao" | "schmarrn" | "skiwasser";
export const SKI_TREATS: readonly { id: SkiTreat; name: string; does: string }[] = [
  { id: "kakao", name: "Heiße Schokolade", does: "Ein Viertel mehr Punkte" },
  { id: "schmarrn", name: "Kaiserschmarrn", does: "Kraft für höhere Sprünge" },
  { id: "skiwasser", name: "Skiwasser", does: "Nach dem Sturz schneller wieder auf" },
];

const MAX_SPRAY = 260;
/** Seconds from the fall until the rider is back on the board. */
/** Boards catch riders up to this height who did not jump on purpose. */
const CATCH = 2.8;
const CRASH_SEC = 1.9;
/** Tumbling, lying in the snow, then getting up (shares of CRASH_SEC). */
const CRASH_ROLL = 0.5;
const CRASH_LIE = 0.72;
/** Free dry ground closest to a place in the water, a step in from the edge, and the way inland (0 = +Z). */
export function nearestShore(city: CityState, x: number, z: number, reach = 14): { x: number; z: number; inland: number } | null {
  const from = worldToCell(city, x, z);
  if (!from) return null;
  let best: { x: number; z: number; inland: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= reach; r += 1) {
    // Everything further out is farther away than what was already found
    if (best && (r - 1) * CELL_SIZE > bestD) break;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : Math.max(1, r * 2)) {
        const cx = from.x + dx;
        const cy = from.y + dy;
        if (!inBounds(city, cx, cy)) continue;
        const i = cellIndex(city, cx, cy);
        if (isWater(city, i) || city.levels[i] || city.services[i]) continue;
        const at = cellToWorld(city, cx, cy);
        const d = Math.hypot(at.x - x, at.z - z);
        if (d >= bestD) continue;
        bestD = d;
        const out = Math.min(2.2, d);
        const k = d > 0.01 ? out / d : 0;
        best = { x: at.x + (x - at.x) * k, z: at.z + (z - at.z) * k, inland: Math.atan2(at.x - x, at.z - z) };
      }
    }
  }
  return best;
}

/** Seconds from the splash until the rider climbs out at the coast. */
const SINK_SEC = 2.6;
/** Below this speed the rider can step off (world units per second). */
const DISMOUNT_SPEED = 2.6;
/** Half the board length in world units (nose to centre). */
const BOARD_HALF = 1.18;
/** Bar or deck above the snow. */
const GRIND_TOP = 1.42;
const GRAVITY = 21.5;

const TOW_GOALS: readonly [TowGoal, string][] = [["up", "Bergauf"], ["down", "Bergab"], ["top", "Zum Gipfel"]];

function snowObstacles(city: CityState): FunparkObstacle[] {
  const free = wakeStreetGrinds(city).map((g): FunparkObstacle => ({ cell: g.id, kind: ServiceKind.FunparkRail, x: g.x, y: g.y - GRIND_TOP, z: g.z, yaw: g.yaw, rise: g.rise, across: 0, len: g.len, scale: 1 }));
  return [...collectFunparkObstacles(city), ...free];
}

export class SnowboardRide {
  active = false;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private city: CityState | null = null;
  private route: SkiRunRoute | null = null;
  private obstacles: FunparkObstacle[] = [];
  /** Kickers beside the run, without the built ones. */
  private shovelled: SnowJump[] = [];
  private opts: SnowboardStartOpts = {};

  private readonly root = new THREE.Group();
  private riderGroup: THREE.Group | null = null;
  private avatarRig: THREE.Group | null = null;
  private boardMeshGroup: THREE.Group | null = null;
  private liftChairGroup: THREE.Group | null = null;
  private boardPivot = new THREE.Group();

  private sprayMesh: THREE.InstancedMesh | null = null;
  private readonly sprayPool: SprayParticle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly sparkColor = new THREE.Color(0xffcc44);
  private readonly dirtColor = new THREE.Color(0x634b35);
  private readonly snowColor = new THREE.Color(0xf7fbff);

  // Physics state
  private x = 0;
  private y = 0;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private speed = 0;
  private carveRoll = 0;
  private slopePitch = 0;
  private airborne = false;
  private airTime = 0;

  // Chairlift ride-up state
  private ridingLift = false;
  private liftProgress = 0;
  private lastMast = 0;
  /** Place on the bench, and how far from its middle: alone everyone sits in the middle. */
  private liftSeat = 0;
  private liftSide = 0;
  private liftMates: LiftSeat[] = [];
  private lift: LiftModel = LIFT_MODELS[0]!;
  /** Schlepplift: how far the rider leans off the track (-1..1) and its speed. */
  private dragLean = 0;
  private dragLeanVel = 0;
  private dragStumble = 0;
  private dragTime = 0;
  private dragMeterEl: HTMLElement | null = null;
  private readonly dragTop = new THREE.Vector3();
  private readonly dragBottom = new THREE.Vector3();
  private readonly dragDir = new THREE.Vector3();
  private readonly dragUp = new THREE.Vector3(0, 1, 0);
  private readonly dragLeft = new THREE.Vector3();
  private readonly dragRight = new THREE.Vector3();
  private rope: RopeLine | null = null;
  private readonly ropeSpot = { x: 0, y: 0, z: 0, yaw: 0 };

  // Grind state
  private grinding = false;
  private grindObs: FunparkObstacle | null = null;
  private grindDir: 1 | -1 = 1;
  private grindCooldown = 0;
  /** The rail just jumped off, with everything joined to it: it may not pull the rider back before the landing. */
  private readonly leftRail = new Set<number>();
  private grindTime = 0;
  private grindsDone = 0;

  // Trick & Combo state
  private trickKind: SnowboardTrickKind | null = null;
  private trickTimer = 0;
  private readonly spin = new BoardSpin();
  /** Half turns the rider stands turned after landing (switch riding). */
  private stanceYaw = 0;
  /** Left-over angle after a landing, eases to zero instead of jumping. */
  private settleYaw = 0;
  private crashTimer = 0;
  private crashDir = 1;
  private bankRoll = 0;
  /** > 0 while the board goes down in the water. */
  private sinkTimer = 0;
  private sinkFrom = 0;
  /** Last place with enough snow under the board. */
  private safe = { x: 0, z: 0 };
  private sprays: SnowCannonSpray[] = [];
  private cityScan = 0;
  private jumps: SnowJump[] = [];
  private jumpGroup: THREE.Group | null = null;
  private gates: SnowGate[] = [];
  private nextGate = 0;
  private gatesHit = 0;
  /** Gates in a row without a miss. */
  private gateRow = 0;
  private track: SnowTrack | null = null;
  /** The second ski leaves its own line. */
  private track2: SnowTrack | null = null;
  private kit = myKit();
  private look: AvatarConfig | null = null;
  /** How fast the ground carries the rider up or down. */
  private groundVy = 0;
  private turnSide = 0;
  private turnHeld = 0;
  private turnChain = 0;
  private turnGap = 0;
  private topSpeed = 0;
  private runDone = false;
  /** Only summit starts count as a timed run from top to valley (#290). */
  private timedRun = true;
  private camRoll = 0;
  private camShake = 0;
  private readonly snowAt = (x: number, z: number): number =>
    this.city ? sampleLiveTerrainHeight(this.city, x, z) + snowVisualLiftAt(this.city, x, z, this.sprays) + snowJumpHeight(this.jumps, x, z) + (this.city ? wakeStreetTop(this.city, x, z) : 0) : 0;
  /** Snow or halfpipe, whichever is on top. */
  private readonly heightAt = (x: number, z: number): number => Math.max(this.snowAt(x, z), pipeHeight(this.pipes, x, z));
  private pipes: FunparkObstacle[] = [];
  /** On the curve of a halfpipe right now. */
  private pipeRide: PipeRide | null = null;
  /** Flying above its coping: the board stays in line with the wall. */
  private pipeAir = false;
  /** Small steps onto and off the curve are smoothed out instead of jumping. */
  private pipeEase = 0;
  private pipeTop = 0;
  private rider: RiderAnimator | null = null;
  private powder: PowderCloud | null = null;
  /** Lean of the whole body during a grab. */
  private grabPitch = 0;
  private readonly flip = new BoardFlip();
  private grabHeld = false;
  /** Buttons that are pressed before the board leaves the snow: the trick starts with the jump. */
  private spinArmed = false;
  private flipArmed = false;
  /** Seconds the jump has been held, -1 = not held. */
  private charge = -1;
  private runTime = 0;
  private trickLabel = "";
  private calloutText = "";
  private calloutTimer = 0;
  private score = 0;
  private pendingPoints = 0;
  private combo = 0;
  private tricksLanded = 0;
  private snowDepthCm = 68;
  private noSnowHintCooldown = 0;

  // Camera
  private readonly eyes = new EyeCam();
  private readonly boardViews = new RideViews<BoardView>("cityline-snowcam", [
    { id: "hinten", name: "Dahinter" },
    { id: "weit", name: "Weit weg" },
    { id: "oben", name: "Von oben" },
    { id: "helm", name: "Helm", limits: HEAD_LIMITS },
  ]);
  private readonly liftViews = new RideViews<LiftView>("cityline-liftcam", [
    { id: "neben", name: "Daneben", limits: { zoomMax: 5 } },
    { id: "sitz", name: "Vom Sitz", limits: HEAD_LIMITS },
    { id: "vorn", name: "Von vorn", limits: { zoomMax: 5 } },
    { id: "hinten", name: "Dahinter", limits: { zoomMax: 5 } },
    { id: "oben", name: "Von oben", limits: { zoomMax: 3.5, liftMin: -0.8 } },
    { id: "hang", name: "Vom Hang", limits: { zoomMin: 0.3 } },
  ]);
  /** Place on the slope where the standing camera is set up. */
  private hangPost = -1;
  private readonly camPivot = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly tmpLookTarget = new THREE.Vector3();
  private camInit = false;

  // Input state
  private readonly keys = new Set<string>();
  private stickSteer = 0;
  private stickThrottle = 0;
  private scriptSteer: number | null = null;
  private scriptThrottle: number | null = null;
  private lastPoseEmitMs = 0;
  private lookSeed = 7;

  // DOM HUD
  private hudEl: HTMLDivElement | null = null;
  private resetBtnEl: HTMLElement | null = null;
  private readonly marker = new RideMarker();
  /** For friends and the replay; null in the lift. */
  pose: Omit<SnowboardPosePayload, "playerId" | "name" | "active"> | null = null;
  private speedValEl: HTMLElement | null = null;
  private noSnowEl: HTMLElement | null = null;
  private noSnowTextEl: HTMLElement | null = null;
  private offBtnEl: HTMLElement | null = null;
  private snowValEl: HTMLElement | null = null;
  private scoreValEl: HTMLElement | null = null;
  private comboValEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private skipLiftBtnEl: HTMLButtonElement | null = null;
  private liftBarEl: HTMLElement | null = null;
  private liftFillEl: HTMLElement | null = null;
  private liftLeftEl: HTMLElement | null = null;
  private againEl: HTMLElement | null = null;
  private midExitEl: HTMLElement | null = null;
  private midBoardedAt = -1;
  private transferEl: HTMLElement | null = null;
  private transferShown = "";
  /** The chair passes a station where another lift branches off. */
  private besideDock = false;
  private transferScan = 0;
  private left: PadStick | null = null;
  private right: PadStick | null = null;
  /** Right stick: only the board. */
  private readonly board = new BoardStick();
  private readonly turn = new BoardTurn();
  private readonly grindSpin = new GrindSpin();
  private readonly moves = new GrindMoves();
  /** Side the rider came from onto the rail: 1 left, -1 right. */
  private grindSide = 0;
  private weight = 0;
  /** Seconds the board has been turned right across in this jump. */
  private shifty = 0;
  private stickFree = false;
  private stickSpin = false;
  private stickFlip = false;
  private leanFree = false;
  /** This jump already had its push off the snow. */
  private popped = false;
  private overGroomer = false;
  private readonly tow = new SnowTow();
  private readonly towHand = new THREE.Vector3();
  private readonly towGrip = new THREE.Vector3();
  private towPillEl: HTMLElement | null = null;
  private towGoalEl: HTMLElement | null = null;
  /** The question where to is open. */
  private towAsk = false;
  private towShown = "";
  private towBtnEl: HTMLElement | null = null;
  private towText = "";
  private towScan = 0;
  private towGot = 0;
  private readonly towMe = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0 };
  private get me(): typeof this.towMe {
    const { x, z, vx, vz, yaw } = this;
    return Object.assign(this.towMe, { x, z, vx, vz, yaw });
  }
  private padWas = 0;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.code;
    if (k === "Escape") {
      e.preventDefault();
      this.stop(true);
      return;
    }
    if (k === "KeyC") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (k === "KeyT") {
      e.preventDefault();
      this.mark();
      return;
    }
    if (k === "KeyR") {
      e.preventDefault();
      this.toStart();
      return;
    }
    if (k === "Space") {
      e.preventDefault();
      if (e.repeat) return;
      if (this.ridingLift) this.skipLift();
      else this.setJumpHeld(true);
      return;
    }
    if (k === "KeyF") {
      e.preventDefault();
      if (!e.repeat) this.dismount();
      return;
    }
    if (k === "KeyL") {
      e.preventDefault();
      if (!e.repeat && this.ridingLift && this.exitAtMidStation()) return;
      if (!e.repeat && this.canTakeLift) this.takeLift();
      else this.keys.add(k);
      return;
    }
    const pick = /^Digit([1-9])$/.exec(k);
    if (pick && this.towGoals && Number(pick[1]) <= 3) {
      if (!e.repeat) this.pickTowGoal(TOW_GOALS[Number(pick[1]) - 1]![0]);
      return;
    }
    if (pick) {
      const view = this.views.all[Number(pick[1]) - 1];
      if (view) this.pickView(view.id);
      return;
    }
    if (e.key === "+" || e.key === "-" || k === "NumpadAdd" || k === "NumpadSubtract") {
      e.preventDefault();
      this.views.cam.zoomBy(e.key === "-" || k === "NumpadSubtract" ? 1.12 : 1 / 1.12);
      return;
    }
    if (k === "KeyH") {
      e.preventDefault();
      if (!e.repeat) this.toggleTow();
      return;
    }
    if (k === "KeyN") {
      e.preventDefault();
      if (!e.repeat) this.triggerJump(0.55, true);
      return;
    }
    if (k === "KeyQ") {
      e.preventDefault();
      if (!e.repeat) this.setSpinHeld(true);
      return;
    }
    if (k === "KeyE") {
      e.preventDefault();
      if (!e.repeat) this.setGrabHeld(true);
      return;
    }
    if (k === "KeyX") {
      e.preventDefault();
      if (!e.repeat) this.setFlipHeld(true);
      return;
    }
    this.keys.add(k);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === "KeyQ") this.setSpinHeld(false);
    if (e.code === "KeyX") this.setFlipHeld(false);
    if (e.code === "KeyE") this.setGrabHeld(false);
    if (e.code === "Space") this.setJumpHeld(false);
  };

  /** Losing the window must not leave keys or the spin stuck. */
  private readonly onBlur = () => {
    this.keys.clear();
    this.letGo();
  };

  get heading(): number { return this.yaw; }

  get state(): SnowboardRideState {
    return {
      active: this.active,
      ridingLift: this.ridingLift,
      camMode: this.views.id === "helm" || this.views.id === "sitz" ? "1p" : "3p",
      view: this.views.id,
      speedKmh: Math.round(this.speed * 3.2),
      snowDepthCm: Math.round(this.snowDepthCm),
      airborne: this.airborne,
      grinding: this.grinding,
      score: Math.round(this.score),
      combo: this.combo,
      activeTrick: this.trickLabel || this.calloutText,
      tricksLanded: this.tricksLanded,
      grindsDone: this.grindsDone,
      x: this.x,
      y: this.y,
      z: this.z,
    };
  }

  start(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    city: CityState,
    anchorCell: number,
    opts: SnowboardStartOpts = {},
  ): void {
    if (this.active) this.stop(false);
    this.cityScan = 0;
    this.sprays = activeSnowCannonSprays(city);
    this.scene = scene;
    this.camera = camera;
    this.city = city;
    this.opts = opts;
    this.route = computeSkiRunRoute(city, anchorCell);
    if (opts.run) this.route = liftRuns(city, this.route.liftCell)[opts.run] ?? this.route;
    this.lift = liftModelOf(city, this.route.liftCell);
    this.rope = new RopeLine(city, this.route, this.lift.id);
    this.obstacles = snowObstacles(city);
    this.pipes = builtPipes(this.obstacles);
    this.boardsRevision = -1;
    this.readBoards();
    this.active = true;
    this.camInit = false;
    this.score = 0;
    this.pendingPoints = 0;
    this.combo = 0;
    this.tricksLanded = 0;
    this.grindsDone = 0;
    this.trickKind = null;
    this.trickLabel = "";
    this.calloutText = "";
    this.calloutTimer = 0;
    this.scriptSteer = null;
    this.scriptThrottle = null;
    this.stickSteer = 0;
    this.stickThrottle = 0;
    this.stickFree = this.leanFree = this.stickSpin = this.stickFlip = false;
    this.board.reset();
    this.turn.reset();
    this.weight = 0;
    this.boardPivot.position.set(0, 0, 0);
    this.keys.clear();

    // Build player snowboarder rig using the polished resident buildAvatarRig!
    const baseAvatar = opts.avatar
      ? { ...opts.avatar, shirtStyle: "jacket" as const, accessory: opts.avatar.accessory === "none" ? ("beanie" as const) : opts.avatar.accessory }
      : makeWinterAvatarConfig(anchorCell + 19);
    this.lookSeed = (baseAvatar.skin + baseAvatar.shirtColor * 7 + baseAvatar.hairColor * 13) | 1;

    this.boardPivot = new THREE.Group();
    this.look = baseAvatar;
    this.dressRider();

    // 0.211: Detailed chairlift seat around the seated player during uphill lift rides
    const chairGrp = new THREE.Group();
    chairGrp.add(playerChair(this.lift.id, liftPaint(city, this.route.liftCell)));
    if (this.lift.id === LIFT_DRAG) {
      const unused = chairGrp.children[0]!;
      chairGrp.remove(unused);
      disposeObject3D(unused);
      chairGrp.add(playerDragBar());
      chairGrp.position.set(0, 0, 0);
    }
    if (this.lift.id === LIFT_TRAM) {
      // Big cabin at real size: its floor is TRAM_FLOOR_DROP below the rope, the player stands on it
      chairGrp.children[0]!.scale.setScalar(1);
      chairGrp.children[0]!.position.set(0, TRAM_FLOOR_DROP, 0);
    }
    chairGrp.visible = false;
    this.liftChairGroup = chairGrp;

    this.root.clear();
    this.root.add(this.boardPivot, chairGrp);

    // Snow-spray & rail-grind spark particle pool
    this.powder = new PowderCloud(scene);
    this.dressRun(city, this.route);
    this.track = new SnowTrack();
    this.track2 = new SnowTrack();
    scene.add(this.jumpGroup!, this.track.mesh, this.track2.mesh);
    const geo = new THREE.IcosahedronGeometry(0.15, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.sprayMesh = new THREE.InstancedMesh(geo, mat, MAX_SPRAY);
    this.sprayMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRAY * 3), 3);
    this.sprayMesh.count = MAX_SPRAY;
    this.sprayMesh.frustumCulled = false;
    this.sprayMesh.renderOrder = 7;
    this.sprayPool.length = 0;
    for (let i = 0; i < MAX_SPRAY; i += 1) {
      this.sprayPool.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 1, maxAge: 0.6, scale: 0.4, spark: false });
      this.dummy.position.set(0, -99, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
      this.sprayMesh.setColorAt(i, this.snowColor);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
    uploadUsed(this.sprayMesh.instanceColor!, this.sprayMesh.count);
    scene.add(this.root, this.sprayMesh);

    document.body.classList.add("snowboard-active");
    this.mountHud();
    const { spot } = this.marker;
    if (spot && this.markedIn === (city.gen?.seed ?? null)) this.marker.set(scene, { ...spot, y: this.heightAt(spot.x, spot.z) });
    else this.marker.clear();
    this.showMark();
    sportGoals.begin("snow", (design) => this.riderGroup && wearBoard(this.riderGroup, design), {
      label: "Ausrüstung",
      names: SNOW_KITS.map((kit) => kit.name),
      notes: SNOW_KITS.map((kit) => kit.does),
      worn: kitIndex,
      pick: (index) => this.wearKit(index),
    });
    this.tow.begin(scene, {
      height: this.heightAt,
      snow: (x, z) => !this.overWater(x, z) && snowUnder(this.city!, x, z, sampleLiveTerrainHeight(this.city!, x, z), this.sprays) >= 0.12,
      friend: (x, z, reach) => opts.towBy?.(x, z, reach) ?? null,
    });
    if (opts.rideLift) {
      if (opts.boardAt) {
        this.x = opts.boardAt.x;
        this.z = opts.boardAt.z;
      }
      this.takeLift();
    }
    else this.resetToSummit();
    this.views.attach();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    playSfx("click");
  }

  /** Figure with the board or skis of the moment. */
  private dressRider(): void {
    this.kit = myKit();
    if (this.riderGroup) {
      this.boardPivot.remove(this.riderGroup);
      disposeObject3D(this.riderGroup);
    }
    const rig = buildAvatarRig(this.look!, { articulated: true });
    this.avatarRig = rig;
    this.riderGroup = addWinterGearToRig(rig, 0xd9452c, this.kit);
    this.boardMeshGroup = (this.riderGroup.children[0] as THREE.Group) ?? null;
    this.riderGroup.scale.setScalar(SNOW_RIDER_SCALE);
    this.rider = new RiderAnimator(rig, snowRider(this.kit));
    this.boardPivot.add(this.riderGroup);
  }

  /** Something else under the feet, right where the rider is. */
  wearKit(index: number): void {
    if (index === kitIndex()) return;
    pickKit(index);
    if (!this.active) return;
    this.dressRider();
    if (sportGoals.worn > 0) wearBoard(this.riderGroup!, sportGoals.worn);
    if (this.ridingLift) this.applySeatedLiftPose(true);
    this.track?.clear();
    this.track2?.clear();
    this.showView();
  }

  private get views(): RideViews<BoardView> | RideViews<LiftView> {
    return this.ridingLift ? this.liftViews : this.boardViews;
  }

  /** Riding and sitting on the lift have their own cameras. */
  private setOnLift(on: boolean): void {
    this.views.detach();
    this.ridingLift = on;
    document.body.classList.toggle("lift-ride", on);
    if (!on) {
      document.body.classList.remove("drag-ride");
      if (this.riderGroup) this.riderGroup.position.y = 0;
    }
    if (!on && this.dragMeterEl) this.dragMeterEl.hidden = true;
    this.camInit = false;
    this.hangPost = -1;
    if (this.active) this.views.attach();
    this.showView();
  }

  /** Snowmobile: take the rope of a friend, call the driver of the resort, or let go. */
  toggleTow(): void {
    if (!this.active || !this.route || this.ridingLift || this.sinkTimer > 0) return;
    if (this.tow.on) return this.dropTow("SEIL LOS!");
    if (this.crashTimer > 0) return;
    const mate = this.tow.friend(this.x, this.z);
    if (mate) {
      this.tow.grab(mate, this.me);
      this.towGot = 0;
      this.showCallout("FESTHALTEN! " + mate.name.toUpperCase() + " ZIEHT DICH");
      return;
    }
    if (this.tow.called) return;
    if (this.snowDepthCm < 15) return this.showCallout("Hier liegt zu wenig Schnee fürs Schneemobil");
    if (pisteNear(this.route, this.x, this.z).dist > 45) return this.showCallout("Das Schneemobil kommt nur an die Piste");
    this.towAsk = !this.towAsk;
    this.showTowGoals();
  }

  /** Where the driver of the resort shall go: asked before they come, and open to change on the rope. */
  private pickTowGoal(goal: TowGoal): void {
    if (!this.route || !this.active) return;
    const summit = goal === "top" && this.route.path.length - pisteNear(this.route, this.x, this.z).along < 26;
    if (summit) return this.showCallout("Du bist schon am Gipfel");
    if (this.towAsk) {
      this.towAsk = false;
      this.tow.call(this.route, this.me, goal);
      this.showCallout("SCHNEEMOBIL KOMMT");
    } else if (this.tow.hired && this.tow.goal !== goal) {
      this.tow.steer(goal);
      playSfx("click");
      this.showCallout({ up: "BERGAUF!", down: "BERGAB!", top: "AUF ZUM GIPFEL!" }[goal]);
    }
    this.showTowGoals();
  }

  private get towGoals(): boolean { return this.towAsk || this.tow.hired; }

  private showTowGoals(): void {
    const el = this.towGoalEl;
    if (!el) return;
    if (this.ridingLift || this.crashTimer > 0 || this.sinkTimer > 0) this.towAsk = false;
    const key = !this.towGoals ? "" : this.towAsk ? "ask" : this.tow.goal;
    if (key === this.towShown) return;
    this.towShown = key;
    el.hidden = !key;
    el.querySelector("b")!.hidden = key !== "ask";
    for (const button of el.querySelectorAll<HTMLElement>("[data-goal]")) button.setAttribute("aria-pressed", String(button.dataset.goal === key));
  }

  private dropTow(text: string): void {
    if (!this.tow.on) return;
    // Pulled up again: the way down counts anew
    if (this.runDone && this.tow.way > 60) {
      this.runDone = false;
      this.runTime = this.score = this.nextGate = this.gatesHit = this.gateRow = 0;
    }
    this.tow.release();
    this.showCallout(text);
  }

  private pullTow(dt: number, steer: number, state: "ground" | "air" | "rail"): void {
    const before = this.tow.way;
    const news = this.tow.step(dt, this.me, steer, state);
    if (news === "taken") this.showCallout("FESTHALTEN! LENKEN SCHWINGT DICH RAUS");
    else if (news === "torn") this.showCallout("SEIL WEG!");
    else if (news === "top") {
      this.runDone = false;
      this.runTime = this.score = this.nextGate = this.gatesHit = this.gateRow = 0;
      this.showCallout("GIPFEL! GUTE ABFAHRT");
    }
    if (!this.tow.on) return;
    ({ vx: this.vx, vz: this.vz, yaw: this.yaw } = this.towMe);
    if (state === "ground") this.speed = Math.max(0, this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw));
    this.towGot += Math.max(0, this.tow.way - before);
    if (this.towGot > 100) {
      this.towGot -= 100;
      sportGoals.hit("tow");
    }
  }

  /** Sit down in the valley station and ride up (again). */
  takeLift(): void {
    if (!this.route || !this.active) return;
    this.letGo();
    this.track?.clear();
    this.track2?.clear();
    this.setOnLift(true);
    const midAlong = this.midBoardAlong();
    this.midBoardedAt = midAlong === undefined ? -1 : midAlong - 2;
    this.boardLift(midAlong);
    this.applySeatedLiftPose(true);
    if (this.lift.id === LIFT_DRAG) {
      // Standing, but the T-bar stays visible behind the rider
      const rig = this.avatarRig;
      if (rig) standOnKit(rig, this.boardMeshGroup);
    }
    this.dragLean = 0;
    this.dragLeanVel = 0;
    this.dragStumble = 0;
    document.body.classList.toggle("drag-ride", this.lift.id === LIFT_DRAG);
    if (this.dragMeterEl) this.dragMeterEl.hidden = this.lift.id !== LIFT_DRAG;
    this.x = this.route.valley.x;
    this.z = this.route.valley.z;
    this.y = this.route.valley.y + 3.2;
    this.yaw = this.rope?.valleyYaw ?? this.route.upYaw;
    this.carveRoll = 0;
    this.camRoll = 0;
    this.showCallout(this.lift.id === LIFT_DRAG ? "AM BÜGEL FESTHALTEN – LINKS/RECHTS HÄLT DIE SPUR" : this.lift.id === 2 ? "MIT DER GONDEL ZUM GIPFEL" : this.lift.id === LIFT_TRAM ? "MIT DER PENDELBAHN ZUM GIPFEL" : "MIT DEM LIFT ZUM GIPFEL");
  }

  /** Beside a friend who is on the way up already, or on a chair of its own. */
  private boardLift(fromAlong?: number): void {
    const length = this.rope!.length;
    const cell = this.route!.liftCell;
    const others = this.opts.liftSeats?.() ?? [];
    const join = liftChairToJoin(this.lift.id, length, cell, others);
    this.liftSeat = join?.seat ?? 0;
    this.liftMates = join?.mates ?? [];
    this.liftSide = join ? LIFT_PLAYER_SEATS[this.lift.id]![join.seat]! : 0;
    let along = fromAlong ?? join?.along ?? length * 0.04;
    if (fromAlong !== undefined) {
      this.liftSeat = 0;
      this.liftMates = [];
    }
    // The chair there is full: take the next one behind it
    if (!join) for (const other of others.filter((o) => o.cell === cell).sort((a, b) => b.along - a.along)) if (Math.abs(other.along - along) < 9) along = other.along - 9;
    this.liftProgress = Math.max(0.01, Math.min(0.95, along / length));
  }

  /** Who sits beside the player, on which place, and the same spot on the rope for all of them. */
  private shareChair(dt: number): void {
    const rope = this.rope!;
    const cell = this.route!.liftCell;
    const along = this.liftProgress * rope.length;
    const me = this.opts.playerId ?? "";
    const all = this.opts.liftSeats?.() ?? [];
    const near = onSameChair(all, cell, along);
    // Whoever sits here stays, also when a slow phone or a slow line lags a few metres behind
    const mates = all.filter((other) => near.includes(other) || (other.cell === cell && Math.abs(other.along - along) < 25 && this.liftMates.some((old) => old.id === other.id)));
    const joined = mates.find((mate) => !this.liftMates.some((old) => old.id === mate.id));
    if (joined) this.showCallout(joined.name.toUpperCase() + " SITZT NEBEN DIR");
    this.liftMates = mates;
    playerSeat.mates = mates.map((mate) => mate.id);
    // Both sat down in the same moment: one of them moves over
    if (mates.some((mate) => mate.seat === this.liftSeat && mate.id < me)) {
      const free = freeLiftSeat(this.lift.id, mates);
      if (free >= 0) this.liftSeat = free;
    }
    const first = mates.reduce<LiftSeat | null>((low, mate) => (mate.seat < (low?.seat ?? this.liftSeat) ? mate : low), null);
    if (first) this.liftProgress = Math.max(0, Math.min(1, this.liftProgress + ((first.along - along) / rope.length) * Math.min(1, dt * 1.5)));
    const side = mates.length > 0 ? LIFT_PLAYER_SEATS[this.lift.id]![this.liftSeat]! : 0;
    this.liftSide += (side - this.liftSide) * Math.min(1, dt * 4);
    this.boardPivot.position.x = this.liftSide;
  }

  private emitLift(): void {
    this.pose = null;
    const now = performance.now();
    if (!this.opts.onPose || now - this.lastPoseEmitMs < 120) return;
    this.lastPoseEmitMs = now;
    this.opts.onPose({
      playerId: this.opts.playerId ?? "", name: this.opts.playerName ?? "Spieler",
      x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: 0, roll: 0, speed: this.liftPace,
      trick: "", grinding: false, airborne: false, lookSeed: this.lookSeed, kit: kitIndex(), active: true,
      gear: "lift", lift: { cell: this.route!.liftCell, along: this.liftProgress * this.rope!.length, seat: this.liftSeat },
    });
  }

  /** Metres per second: as fast as the other chairs, only very long lifts pull a little harder. */
  private get liftPace(): number {
    // Beginners' drag lift and the big tramway keep their own, steady pace
    if (this.lift.id === LIFT_DRAG || this.lift.id === LIFT_TRAM) return this.lift.speed;
    return Math.max(this.rope!.length / LIFT_LONGEST_SEC, this.lift.speed);
  }

  /** Mid station close enough to board, as distance along the rope. */
  private midBoardAlong(): number | undefined {
    const r = this.route;
    if (!r || !this.rope) return undefined;
    if (Math.hypot(this.x - r.valley.x, this.z - r.valley.z) < 34) return undefined;
    let best: number | undefined;
    let bestD = 28;
    for (const mid of this.rope.midStations()) {
      const d = Math.hypot(this.x - mid.x, this.z - mid.z);
      if (d < bestD) { bestD = d; best = mid.along + 2; }
    }
    return best;
  }

  /** Mid station the chair is passing right now. */
  private midExit(): { along: number; x: number; y: number; z: number; yaw: number } | null {
    if (!this.ridingLift || !this.rope) return null;
    const along = this.liftProgress * this.rope.length;
    for (const mid of this.rope.midStations()) {
      // Just boarded here: don't offer to get off at the same station
      if (mid.along === this.midBoardedAt) continue;
      if (Math.abs(mid.along - along) < 14) return mid;
    }
    return null;
  }

  /** Lifts to change to right here: on the chair while it passes the station, or standing beside it. */
  private showTransfers(): void {
    const el = this.transferEl;
    if (!el || !this.city || !this.route || (this.transferScan += 1) % 10 !== 0) return;
    const mid = this.midExit();
    this.besideDock = this.ridingLift && liftTransfers(this.city, this.route.liftCell, this.x, this.z, 24).length > 0;
    const free = mid !== null || (!this.ridingLift && !this.airborne && this.crashTimer <= 0 && this.sinkTimer <= 0 && !this.tow.on && !this.towAsk && this.speed < 12);
    const list = free ? liftTransfers(this.city, this.route.liftCell, mid?.x ?? this.x, mid?.z ?? this.z) : [];
    const key = list.map((to) => to.lift).join();
    if (key === this.transferShown) return;
    this.transferShown = key;
    el.hidden = list.length === 0;
    el.replaceChildren(...list.map((to) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Umsteigen: " + liftLabel(this.city!, to.lift);
      button.addEventListener("click", () => this.opts.onTransfer?.(to));
      return button;
    }));
  }

  /** Step off at the mid station the chair is passing. */
  exitAtMidStation(): boolean {
    const mid = this.midExit();
    if (!mid || !this.route) return false;
    this.tow.release();
    this.setOnLift(false);
    playerSeat.cell = -1;
    this.applySeatedLiftPose(false);
    this.liftMates = [];
    playerSeat.mates = [];
    this.boardPivot.position.x = 0;
    // Leave on the side nearest to the piste, on dry and level ground.
    const sides = [6, -6].map((side) => {
      const x = mid.x + Math.cos(mid.yaw) * side;
      const z = mid.z - Math.sin(mid.yaw) * side;
      const h = this.heightAt(x, z);
      const cell = this.city ? worldToCell(this.city, x, z) : null;
      let score = Math.abs(h - mid.y) * 2 + pisteNear(this.route!, x, z).dist * 0.05;
      if (!cell || !this.city || this.overWater(x, z)) score += 1000;
      else if (this.city.services[cellIndex(this.city, cell.x, cell.y)]) score += 20;
      return { x, z, score };
    });
    const out = sides[1]!.score + 0.5 < sides[0]!.score ? sides[1]! : sides[0]!;
    this.x = out.x;
    this.z = out.z;
    this.y = this.heightAt(this.x, this.z);
    this.yaw = mid.yaw + Math.PI;
    this.runAt = pisteNear(this.route, this.x, this.z).along;
    this.root.position.set(this.x, this.y, this.z);
    this.vy = 0;
    this.groundVy = 0;
    this.runDone = false;
    this.speed = 2;
    this.vx = Math.sin(this.yaw) * this.speed;
    this.vz = Math.cos(this.yaw) * this.speed;
    this.safe = { x: this.x, z: this.z };
    this.showCallout("AUSSTIEG AN DER ZWISCHENSTATION");
    this.updateHud();
    return true;
  }

  /** Standing near the valley station (or having finished the run). */
  private get canTakeLift(): boolean {
    const r = this.route;
    if (!r || !this.active || this.ridingLift || this.airborne || this.crashTimer > 0 || this.sinkTimer > 0) return false;
    if (this.runDone || (this.speed < 12 && Math.hypot(this.x - r.valley.x, this.z - r.valley.z) < 34)) return true;
    return this.speed < 12 && this.midBoardAlong() !== undefined;
  }

  /** Session marker: R brings one back here instead of to the summit. */
  private mark(): void {
    if (this.ridingLift || this.sinkTimer > 0) return this.showCallout("ERST AUF DEN SCHNEE");
    // In the air or on a rail: where the ground was last
    const { x, z } = this.airborne || this.grinding ? this.safe : { x: this.x, z: this.z };
    this.marker.set(this.root.parent!, { x, y: this.heightAt(x, z), z, yaw: this.airborne ? Math.atan2(this.vx, this.vz) : this.yaw });
    this.markedIn = this.city?.gen?.seed ?? null;
    this.showMark();
    playSfx("toggle");
    this.showCallout("MARKER GESETZT");
  }

  /** A city the marker belongs to: it stays when one gets off and comes back. */
  private markedIn: number | string | null = null;
  private showMark(): void {
    const button = this.hudEl?.querySelector<HTMLElement>("[data-sb-spot]");
    if (button) button.hidden = !this.marker.spot;
  }

  /** To the own flag, or to the summit without one. */
  toStart(): void {
    const { spot } = this.marker;
    if (spot) this.opts.startAt = { x: spot.x, z: spot.z };
    const aside = this.opts.aside;
    if (spot) this.opts.aside = 0;
    this.resetToSummit();
    this.opts.aside = aside;
    if (!spot) return;
    this.yaw = spot.yaw;
    this.vx = Math.sin(this.yaw) * this.speed;
    this.vz = Math.cos(this.yaw) * this.speed;
    this.showCallout("NEUER VERSUCH");
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    this.replayList.length = 0;
    this.replayList.push(this.root);
    return this.replayList;
  }
  outsideView(v: OutsideVisibility): void {
    v.set(this.avatarRig?.userData.head as THREE.Object3D | undefined, true);
    v.set(this.riderGroup, true);
  }

  get models(): THREE.Object3D[] { return [this.root]; }

  /** Read-only measurements for browser tests. */
  debugGeometry(): Record<string, unknown> {
    this.root.updateWorldMatrix(true, true);
    const pos = (o: THREE.Object3D | null | undefined): number[] | null => o ? o.getWorldPosition(new THREE.Vector3()).toArray() : null;
    const bar = this.liftChairGroup?.getObjectByName("drag-bar");
    const rig = this.avatarRig;
    const deck = this.boardMeshGroup;
    const skis = deck?.userData.skis as THREE.Object3D[] | undefined;
    const decks = skis ? skis.map((s) => s.children[0]!) : deck?.children[0] ? [deck.children[0]] : [];
    return {
      root: pos(this.root),
      ground: this.heightAt(this.x, this.z),
      bar: pos(bar),
      barVisible: !!bar && !!this.liftChairGroup?.visible,
      grips: bar ? [-0.34, 0.34].map((x) => bar.localToWorld(new THREE.Vector3(x, 0, 0)).toArray()) : null,
      hands: rig ? [pos(rig.userData.leftHand), pos(rig.userData.rightHand)] : null,
      decks: decks.map((d) => pos(d)),
      camera: this.camera ? this.camera.position.toArray() : null,
      cameraDistance: this.camera ? this.camera.position.distanceTo(this.root.position) : null,
    };
  }

  resetToSummit(): void {
    if (!this.route || !this.city) return;
    this.tow.release();
    this.setOnLift(false);
    playerSeat.cell = -1;
    this.applySeatedLiftPose(false);
    this.liftMates = [];
    playerSeat.mates = [];
    this.boardPivot.position.x = 0;
    this.grinding = false;
    this.grindObs = null;
    this.grindBoard = null;
    this.pipeRide = null;
    this.pipeAir = false;
    this.pipeEase = 0;
    this.airborne = false;
    this.airTime = 0;
    this.trickKind = null;
    this.spin.reset();
    this.stanceYaw = 0;
    this.settleYaw = 0;
    this.crashTimer = 0;
    this.sinkTimer = 0;
    this.rider?.reset();
    this.grabPitch = 0;
    this.flip.reset();
    this.trickLabel = "";
    this.pendingPoints = 0;
    this.combo = 0;

    // Beside the summit station, in the middle of the run
    const at = this.opts.startAt;
    this.opts.startAt = undefined;
    this.timedRun = !at;
    const start = pistePoint(this.route, this.route.path.length);
    const aside = this.opts.aside ?? 0;
    this.runAt = this.route.path.length;
    let down = pisteDownYaw(this.route, this.runAt);
    this.x = (at ?? start).x + Math.cos(down) * aside;
    this.z = (at ?? start).z - Math.sin(down) * aside;
    if (at) {
      this.runAt = pisteNear(this.route, this.x, this.z).along;
      // Nose where it goes down
      const here = (x: number, z: number): number => this.heightAt(this.x + x, this.z + z);
      const fallX = here(-3, 0) - here(3, 0);
      const fallZ = here(0, -3) - here(0, 3);
      if (Math.hypot(fallX, fallZ) > 0.1) down = Math.atan2(fallX, fallZ);
    }
    this.y = this.heightAt(this.x, this.z);
    this.safe = { x: this.x, z: this.z };
    this.yaw = down;
    this.speed = 7;
    this.vx = Math.sin(this.yaw) * this.speed;
    this.vz = Math.cos(this.yaw) * this.speed;
    this.vy = 0;
    this.groundVy = 0;
    this.turnChain = 0;
    this.topSpeed = 0;
    this.runDone = false;
    this.runTime = 0;
    this.nextGate = 0;
    this.gatesHit = 0;
    this.gateRow = 0;
    this.score = 0;
    this.letGo();
    this.track?.clear();
    this.track2?.clear();
    this.carveRoll = 0;
    this.camInit = false;
    this.showCallout("LOS GEHT'S!");
  }

  /** Pose the resident avatar properly seated inside the chairlift seat (or restore standing stance). */
  private applySeatedLiftPose(seated: boolean): void {
    if (this.liftChairGroup) this.liftChairGroup.visible = seated;
    const rig = this.avatarRig;
    const board = this.boardMeshGroup;
    if (!rig) return;
    if (seated && this.lift.id !== LIFT_DRAG) {
      seatOnLift(rig, board);
    } else {
      standOnKit(rig, board);
    }
  }

  private rideDragLift(dt: number, rope: RopeLine): void {
    this.readPad();
    let steer = this.scriptSteer !== null ? this.scriptSteer : this.stickSteer;
    if (this.scriptSteer === null) {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    }
    steer = Math.max(-1, Math.min(1, steer));
    this.dragTime += dt;
    const t = this.dragTime;
    // Gentle, slow disturbances: bumps and a pull to one side
    const push = Math.sin(t * 0.9) * 0.32 + Math.sin(t * 1.7 + 1.3) * 0.2 + Math.sin(t * 0.37 + 0.4) * 0.22;
    if (this.dragStumble > 0) {
      this.dragStumble -= dt;
      this.dragLeanVel *= Math.exp(-dt * 4);
      this.dragLean += (0 - this.dragLean) * Math.min(1, dt * 2.5);
    } else {
      // Slightly unstable, like standing on a moving bar, but the input is stronger than the drift
      this.dragLeanVel += (this.dragLean * 0.9 + push - steer * 2.2) * dt;
      this.dragLeanVel *= Math.exp(-dt * 1.6);
      this.dragLean += this.dragLeanVel * dt;
    }
    if (Math.abs(this.dragLean) > 1) {
      this.dragLean = Math.sign(this.dragLean);
      this.dragStumble = 1.1;
      this.showCallout('HUCH! GLEICHGEWICHT HALTEN');
    }
    this.liftProgress += (dt * this.liftPace * (this.dragStumble > 0 ? 0.55 : 1)) / rope.length;
    const along = Math.min(1, this.liftProgress) * rope.length;
    rope.place(along * 0.9999, this.ropeSpot);
    playerSeat.cell = this.route!.liftCell;
    playerSeat.along = along;
    playerSeat.root = this.root;
    const side = this.dragLean * 0.9;
    const yaw = this.ropeSpot.yaw;
    this.x = this.ropeSpot.x + Math.cos(yaw) * side;
    this.z = this.ropeSpot.z - Math.sin(yaw) * side;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const surface = this.heightAt;
    this.y = surface(this.x, this.z);
    this.yaw = yaw;
    this.speed = this.liftPace;
    // The whole length follows uneven ground: neither nose nor tail sinks into it
    this.slopePitch = -Math.atan2(surface(this.x + fx, this.z + fz) - surface(this.x - fx, this.z - fz), 2);
    this.root.position.set(this.x, this.y, this.z);
    const slope = -Math.tan(this.slopePitch);
    let clear = 0;
    for (let d = -1.25; d <= 1.25; d += 0.25) {
      const rise = surface(this.x + fx * d, this.z + fz * d) - (this.y + slope * d);
      if (rise > clear) clear = rise;
    }
    this.root.position.y += Math.min(clear, 0.9) + 0.01;
    this.root.rotation.set(0, yaw, 0);
    // The whole length of the board or skis follows the snow; the underside of the deck sits on it
    this.boardPivot.rotation.set(this.slopePitch, 0, 0, 'YXZ');
    this.boardPivot.position.set(0, 0, 0);
    const rig = this.avatarRig;
    if (rig) standOnKit(rig, this.boardMeshGroup);
    if (this.riderGroup) this.riderGroup.position.y = -0.036 * SNOW_RIDER_SCALE;
    loopSound('lift', 0.5, 0.4);
    this.rider?.update(dt, { mode: 'ride', boardY: this.y, lean: -this.dragLean * 0.5, roll: 0, speed: 0.5, load: this.dragStumble > 0 ? 0.7 : 0, airborne: false, airTime: 0, spinRate: 0, flip: 0, grab: 'none', grinding: false });
    const holder = this.liftChairGroup;
    if (holder && rig) {
      holder.position.set(0, 0, 0);
      holder.rotation.set(0, 0, 0);
      const drag = holder.children[0]!;
      const bar = drag.children[0]!;
      const stem = drag.children[1]!;
      // 0.303.48: behind the rider under the seat, like a real T-bar pulled between the legs
      bar.position.set(0, 0.8, -0.24);
      rig.localToWorld(bar.position);
      holder.updateWorldMatrix(true, false);
      holder.worldToLocal(bar.position);
      bar.rotation.set(this.slopePitch, rig.rotation.y, 0, 'YXZ');
      this.dragLeft.set(-0.34, 0, 0);
      this.dragRight.set(0.34, 0, 0);
      // Beside the rider, at the end of the bar: the face stays visible. Then above the head over to the rope
      const upper = drag.children[2]!;
      bar.updateMatrix();
      this.dragBottom.set(0.93, 0, 0).applyMatrix4(bar.matrix);
      this.dragTop.set(this.dragBottom.x, this.dragBottom.y + 1.45, this.dragBottom.z);
      this.dragDir.subVectors(this.dragTop, this.dragBottom);
      const length = this.dragDir.length();
      stem.position.copy(this.dragBottom).addScaledVector(this.dragDir, 0.5);
      stem.quaternion.setFromUnitVectors(this.dragUp, this.dragDir.divideScalar(Math.max(0.001, length)));
      stem.scale.set(1, length, 1);
      this.dragDir.set(-side, Math.max(this.dragTop.y + 0.3, this.ropeSpot.y - this.y), 0).sub(this.dragTop);
      const upperLength = this.dragDir.length();
      upper.position.copy(this.dragTop).addScaledVector(this.dragDir, 0.5);
      upper.quaternion.setFromUnitVectors(this.dragUp, this.dragDir.divideScalar(Math.max(0.001, upperLength)));
      upper.scale.set(1, upperLength, 1);
      holder.updateWorldMatrix(true, true);
      bar.localToWorld(this.dragLeft);
      bar.localToWorld(this.dragRight);
      this.rider?.holdBar(this.dragLeft, this.dragRight);
    }
    this.updateCamera(dt);
    this.updateHud();
    this.emitLift();
    if (this.dragMeterEl) {
      const dot = this.dragMeterEl.querySelector<HTMLElement>('[data-sb-balance-dot]');
      if (dot) dot.style.left = (50 + this.dragLean * 46) + '%';
      this.dragMeterEl.classList.toggle('warn', Math.abs(this.dragLean) > 0.6);
    }
    if (this.liftProgress >= 1) {
      this.boardPivot.rotation.set(0, 0, 0);
      this.boardPivot.position.y = 0;
      if (this.liftChairGroup) this.liftChairGroup.position.x = 0;
      this.resetToSummit();
    }
  }
  skipLift(): void {
    if (!this.ridingLift) return;
    this.resetToSummit();
  }

  toggleCamera(mode?: SnowboardCamMode): void {
    if (mode === undefined) this.views.pick();
    else if (this.ridingLift) this.liftViews.pick(mode === "1p" ? "sitz" : "neben");
    else this.boardViews.pick(mode === "1p" ? "helm" : "hinten");
    this.showView();
  }

  pickView(id: string): void {
    (this.views as RideViews<string>).pick(id);
    this.showView();
  }

  /** Buttons and rider for the current camera choice. */
  private showView(): void {
    const id = this.views.id;
    const own = id === "helm" || id === "sitz";
    // From the own eyes the body stays (knees, board), only the head would be in the way
    const head = this.avatarRig?.userData.head as THREE.Object3D | undefined;
    if (head) head.visible = !own;
    if (this.riderGroup) this.riderGroup.visible = id !== "helm";
    // A cut, not a flight: gliding over would lead right through the chair
    this.camInit = false;
    setRideButton(this.camBtnEl, "Kamera: " + this.views.name);
    if (this.skipLiftBtnEl) this.skipLiftBtnEl.hidden = !this.ridingLift;
    if (this.resetBtnEl) this.resetBtnEl.hidden = this.ridingLift;
    if (this.camBtnEl) this.camBtnEl.hidden = this.ridingLift;
    if (this.liftBarEl) this.liftBarEl.hidden = !this.ridingLift;
    this.liftBarEl?.querySelectorAll<HTMLElement>("[data-view]").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.view === id)));
  }

  setScriptInput(steer: number | null, throttle: number | null = null): void {
    this.scriptSteer = steer === null ? null : Math.max(-1, Math.min(1, steer));
    this.scriptThrottle = throttle === null ? null : Math.max(-1, Math.min(1, throttle));
  }

  private get busy(): boolean {
    return !this.active || this.ridingLift || this.crashTimer > 0 || this.sinkTimer > 0;
  }

  /** Hold to crouch, let go to jump: the longer, the higher (half a second is enough). */
  setJumpHeld(held: boolean): void {
    if (held) {
      if (!this.busy && this.charge < 0) this.charge = 0;
      return;
    }
    const charge = this.charge;
    this.charge = -1;
    if (charge >= 0) this.triggerJump(Math.min(1, charge / 0.5));
  }

  private letGo(): void {
    this.charge = -1;
    this.setSpinHeld(false);
    this.setFlipHeld(false);
    this.setGrabHeld(false);
  }

  triggerJump(power = 0.55, nollie = false): boolean {
    if (this.busy) return false;
    if (this.grinding) {
      const board = this.grindBoard;
      const rail = this.grindObs;
      const railDir = this.grindDir;
      // Pop off rail/box with bonus!
      this.finishGrind(true);
      this.takeOff(7 + power * 3.4);
      if (board) this.leaveBoard(board);
      else {
        // Leaning sideways jumps off to that side; straight ollie stays over the rail so Ollie -> 180 -> keep grinding works!
        const side = this.steerInput();
        if (Math.abs(side) > 0.3) {
          const push = side * 4.8;
          this.vx += Math.cos(this.yaw) * push;
          this.vz -= Math.sin(this.yaw) * push;
          this.grindCooldown = 0.45;
        } else {
          this.grindCooldown = 0.16;
        }
        void rail;
        void railDir;
      }
      return true;
    }
    if (this.airborne) return false;
    // The jump adds to the way the snow already carries the rider, otherwise a rise swallows it
    this.takeOff(6.4 + power * 5 + Math.min(3, this.speed * 0.12) + Math.max(0, this.groundVy) * 0.8);
    this.popped = true;
    this.reachBoard();
    sportGoals.tried(nollie ? "Nollie" : "Ollie");
    this.pendingPoints += Math.round(30 + power * 50);
    if (nollie) {
      this.pendingPoints += 40;
      this.showCallout("NOLLIE!");
    } else if (power > 0.9) this.showCallout("HOHER OLLIE!");
    return true;
  }

  /** The board leaves the snow. Tricks whose button is already held start right here. */
  private takeOff(vy: number): void {
    this.vy = vy * this.kit.pop * (this.opts.treat === "schmarrn" ? 1.14 : 1);
    if (this.pipeRide) {
      // High on the wall every jump goes straight up along it
      if (pipePose(this.pipeRide).angle > 0.6) {
        ({ vx: this.vx, vz: this.vz } = dropIn(this.pipeRide));
        this.pipeAir = true;
        this.pipeTop = this.y;
      }
      this.pipeRide = null;
    }
    this.airborne = true;
    this.airTime = 0;
    this.shifty = 0;
    this.popped = false;
    this.overGroomer = false;
    this.combo = Math.max(1, this.combo);
    playSfx("whoosh");
    if (this.spinArmed) this.startSpin(null);
    if (this.flipArmed) this.startFlip(false);
    if (this.grabHeld) this.startGrab();
  }

  /** To the left counts positive. */
  private steerInput(): number {
    return this.scriptSteer ?? (this.stickSteer || (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0));
  }

  /** Free spin: turns as long as it is held. On the snow the button only winds up, the turn starts with the jump. */
  setSpinHeld(held: boolean): void {
    this.spinArmed = held && !this.busy;
    if (!held) this.spin.release();
    else if (this.spinArmed && this.airborne && !this.spin.held) this.startSpin(null);
  }

  /** Free flip: the rider has to turn it all the way. Stick or W forward = frontflip. */
  setFlipHeld(held: boolean): void {
    this.flipArmed = held && !this.busy;
    if (!held) this.flip.release();
    else if (this.flipArmed && this.airborne && !this.flip.held) this.startFlip(false);
  }

  /** Hand on the board as long as the button is held; let go before landing. */
  setGrabHeld(held: boolean): void {
    this.grabHeld = held && !this.busy;
    if (this.grabHeld && this.airborne && this.trickKind !== "grab") this.startGrab();
  }

  private startFlip(once: boolean, way?: 1 | -1): void {
    if (!this.flip.active) this.combo += 1;
    const push = this.scriptThrottle ?? (this.stickThrottle || (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0));
    const dir = way ?? (push > 0.5 ? -1 : 1);
    this.flip.press(dir, once);
    this.trickLabel = dir < 0 ? "FRONTFLIP" : "BACKFLIP";
    this.showCallout(this.trickLabel);
    playSfx("click");
  }

  private startGrab(): void {
    this.trickKind = "grab";
    this.trickTimer = 0;
    this.combo += 1;
    this.trickLabel = this.kit.kind === "board" ? "INDY GRAB" : "SAFETY GRAB";
    sportGoals.tried("Indy Grab");
    this.pendingPoints += 90;
    playSfx("click");
  }

  private startSpin(autoStop: number | null, way = 0): void {
    if (Math.abs(this.spin.angle) < 0.05) this.combo += 1;
    const steer = way || this.steerInput();
    this.spin.press(Math.abs(steer) > 0.15 ? steer : 0, autoStop);
    this.trickLabel = "SPIN";
    playSfx("click");
  }

  /** One finished trick for scripts, from the snow with a jump. */
  triggerTrick(kind: SnowboardTrickKind): boolean {
    if (this.busy) return false;
    if (!this.airborne) this.triggerJump(1);
    if (kind === "spin360") {
      if (this.spin.held) return false;
      this.startSpin(Math.abs(this.spin.angle) + Math.PI * 2);
    } else if (kind === "backflip") {
      if (this.flip.active) return false;
      this.startFlip(true);
    } else {
      if (this.trickKind) return false;
      this.startGrab();
    }
    return true;
  }

  /** Slow enough (or stuck on grass): step off the board and walk on from here. */
  private get canDismount(): boolean {
    return this.active && !this.ridingLift && !this.airborne && !this.grinding && this.crashTimer <= 0 && this.sinkTimer <= 0 && this.speed <= DISMOUNT_SPEED;
  }

  dismount(): boolean {
    if (!this.canDismount) {
      if (this.active && !this.ridingLift && this.sinkTimer <= 0) this.showCallout("Zum Absteigen erst abbremsen");
      return false;
    }
    const at = { x: this.x, z: this.z, yaw: this.yaw };
    const go = this.opts.onDismount;
    this.stop(!go);
    go?.(at.x, at.z, at.yaw);
    return true;
  }

  private overWater(x = this.x, z = this.z): boolean {
    if (!this.city) return false;
    const cell = worldToCell(this.city, x, z);
    return cell !== null && isWater(this.city, cellIndex(this.city, cell.x, cell.y));
  }

  /** A snowboard does not float: it goes down, the rider swims ashore and walks on from there. */
  private sink(): void {
    this.tow.release();
    this.sinkTimer = SINK_SEC;
    this.sinkFrom = Math.max(this.y, -0.14);
    this.airborne = false;
    this.spin.reset();
    this.settleYaw = 0;
    this.trickKind = null;
    this.grabPitch = 0;
    this.flip.reset();
    this.pendingPoints = 0;
    this.combo = 0;
    this.turnChain = 0;
    this.trickLabel = "";
    this.vy = 0;
    this.showCallout("PLATSCH! Ein Snowboard schwimmt nicht");
    this.calloutTimer = SINK_SEC;
    this.powder?.burst(this.x, this.sinkFrom + 0.2, this.z, this.vx * 0.3, this.vz * 0.3, 40, 5.2);
    playSfx("splash");
  }

  private stepSinking(dt: number): void {
    this.sinkTimer -= dt;
    const k = Math.min(1, 1 - this.sinkTimer / SINK_SEC);
    this.speed *= Math.exp(-dt * 3.4);
    this.vx *= Math.exp(-dt * 3.4);
    this.vz *= Math.exp(-dt * 3.4);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    // Bob once, then down
    this.y = this.sinkFrom - 3.4 * Math.max(0, k - 0.12) ** 1.4 + Math.sin(k * Math.PI * 5) * 0.12 * (1 - k);
    this.slopePitch += (-0.55 - this.slopePitch) * Math.min(1, dt * 2.4);
    this.carveRoll += (0.3 - this.carveRoll) * Math.min(1, dt * 2);
    if (Math.random() < 0.3 * (1 - k)) this.powder?.burst(this.x, this.sinkFrom + 0.05, this.z, 0, 0, 1, 1.4);
    if (this.sinkTimer > 0) return;
    this.sinkTimer = 0;
    const shore = this.city && this.opts.onDismount ? nearestShore(this.city, this.x, this.z) : null;
    if (shore) {
      const go = this.opts.onDismount!;
      this.stop(false);
      go(shore.x, shore.z, shore.inland, true);
      return;
    }
    this.x = this.safe.x;
    this.z = this.safe.z;
    this.y = this.heightAt(this.x, this.z);
    this.yaw = this.route ? pisteDownYaw(this.route, this.alongRun()) : this.yaw;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.groundVy = 0;
    this.slopePitch = 0;
    this.carveRoll = 0;
    this.camInit = false;
    this.rider?.reset();
    this.track?.clear();
    this.track2?.clear();
    this.showCallout("ZURÜCK AUF DEM SCHNEE");
  }

  private crash(): void {
    sportGoals.failed();
    this.tow.release();
    this.pipeRide = null;
    this.pipeAir = false;
    this.crashTimer = CRASH_SEC;
    this.crashDir = Math.sign(this.spin.rate || this.spin.angle || 1);
    this.spin.reset();
    this.settleYaw = 0;
    this.trickKind = null;
    this.grabPitch = 0;
    this.flip.reset();
    this.pendingPoints = 0;
    this.combo = 0;
    this.trickLabel = "STURZ";
    this.showCallout("STURZ!");
    this.powder?.burst(this.x, this.y + 0.3, this.z, this.vx * 0.5, this.vz * 0.5, 34, 4.6);
    this.emitSpray(40, false);
    splashLensSnow(this.boardViews.id === "helm" ? 1 : 0.55);
    playSfx("whoosh");
  }

  /** Touch down: straight board = clean, across = fall. */
  /** Riding into the groomer hurts, jumping over it is a trick. */
  private checkGroomer(fromX: number, fromZ: number): void {
    const g = groomerSpot.at;
    if (!g || this.crashTimer > 0) return;
    const dx = this.x - g.x;
    const dz = this.z - g.z;
    const side = Math.cos(g.yaw) * dx - Math.sin(g.yaw) * dz;
    const along = Math.sin(g.yaw) * dx + Math.cos(g.yaw) * dz;
    if (Math.abs(side) > GROOMER_SIZE.x + 0.3 || Math.abs(along) > GROOMER_SIZE.z + 0.4) return;
    if (this.airborne && this.y > g.y + GROOMER_SIZE.height) {
      if (this.overGroomer) return;
      this.overGroomer = true;
      this.combo += 1;
      this.pendingPoints += 500;
      sportGoals.hit("groomer");
      this.showCallout("ÜBER DIE PISTENRAUPE!");
      return;
    }
    const speed = this.speed;
    this.x = fromX;
    this.z = fromZ;
    if (speed > 5 || this.airborne) {
      this.airborne = false;
      this.vy = 0;
      this.crash();
      this.showCallout("IN DIE PISTENRAUPE GEKRACHT!");
    }
    // Bounces off to the side it came from
    const out = Math.sign(side) || 1;
    this.vx = Math.cos(g.yaw) * out * 3;
    this.vz = -Math.sin(g.yaw) * out * 3;
    this.yaw = Math.atan2(this.vx, this.vz);
    this.speed = Math.min(3, speed);
  }

  private land(hit = 0): void {
    const spun = Math.abs(this.spin.angle) > 0.05;
    const result = judgeSpinLanding(this.spin.angle);
    const flipped = Math.abs(this.flip.angle) > 0.05;
    const flip = judgeFlipLanding(this.flip.angle);
    const back = this.flip.angle > 0;
    const air = this.airTime;
    if (air > 0.25) playSound("landSnow", Math.min(1, 0.35 + air * 0.45));
    // Still holding the board: that costs balance
    const late = this.trickKind === "grab" && this.grabHeld && this.trickTimer > 0.25;
    this.trickKind = null;
    this.grabPitch = 0;
    if ((flipped && flip.grade === "crash") || (spun && result.grade === "crash")) {
      this.crash();
      return;
    }
    // Still across when the snow comes: the edge catches
    const shaky = Math.abs(this.turn.angle) > 1.1 || result.grade === "shaky" || (flipped && flip.grade === "shaky") || late;
    if (flipped) this.pendingPoints += flip.turns * 320 + Math.max(0, flip.turns - 1) * 180;
    this.flip.reset();
    if (spun) {
      if (result.flipped) this.stanceYaw = this.stanceYaw > 0.1 ? 0 : Math.PI;
      this.settleYaw = result.rest;
      this.pendingPoints += spinPoints(result.halfTurns);
    }
    if (this.shifty > 0.25) this.pendingPoints += Math.round(80 + Math.min(1, this.shifty) * 90);
    this.shifty = 0;
    if (shaky) {
      this.pendingPoints = Math.round(this.pendingPoints * 0.5);
      this.speed *= 0.7;
    }
    this.spin.reset();
    this.trickLabel = "";
    const soft = hit < 9;
    if (air > 0.55) {
      this.pendingPoints += Math.round(air * 110);
      // Steep landing keeps the speed, flat landing costs some
      this.speed = Math.max(5, this.speed + (soft ? 2.6 : -Math.min(7, (hit - 9) * 0.55)));
      this.camShake = Math.max(this.camShake, Math.min(1, hit / 22));
    }
    const depth = this.snowDepthCm / 100;
    const force = Math.min(1, air * 0.7 + this.speed / 60);
    this.emitSpray(Math.round(8 + 26 * force * depth), false);
    this.powder?.burst(this.x, this.y + 0.2, this.z, this.vx * 0.55, this.vz * 0.55, Math.round((6 + 22 * force) * depth), 2.4 + 2.2 * force);
    if (this.boardViews.id === "helm" && force * depth > 0.45) splashLensSnow(force * depth);
    if (!shaky && air > 0.4) sportGoals.hit("land");
    if (air > 0.4) sportGoals.hit("air", air);
    if (spun && !shaky) {
      sportGoals.tried(`${result.halfTurns * 180}°`);
      sportGoals.hit("spin", result.halfTurns);
      if (result.halfTurns >= 2) sportGoals.hit("spin360");
    }
    if (flipped && flip.turns > 0) {
      sportGoals.hit(back ? "backflip" : "frontflip");
      sportGoals.hit("flips", flip.turns);
      sportGoals.tried((flip.turns > 1 ? "2× " : "") + (back ? "Backflip" : "Frontflip"));
    }
    sportGoals.landed();
    if (this.pendingPoints > 0) {
      const spinName = spun && result.halfTurns > 0 ? spinLabel(result.halfTurns) + " · " : "";
      const flipName = flipped && flip.turns > 0 ? (flip.turns > 1 ? flip.turns + "× " : "") + (back ? "BACKFLIP" : "FRONTFLIP") + " · " : "";
      this.bankCombo(flipName + spinName + (late ? "GRAB ZU SPÄT LOSGELASSEN" : shaky ? "WACKELIG" : soft && air > 0.55 ? "BUTTERWEICH" : "SAUBERE LANDUNG"));
    }
  }

  /** Linked turns: swing from edge to edge without a pause to keep the flow (and get faster). */
  private linkTurns(steer: number, dt: number): void {
    const side = Math.abs(steer) > 0.45 ? Math.sign(steer) : 0;
    this.turnGap += dt;
    if (side !== 0 && side === this.turnSide) {
      this.turnHeld += dt;
      this.turnGap = 0;
    } else if (side !== 0) {
      if (this.turnSide !== 0 && this.turnHeld > 0.3 && this.turnGap < 0.6 && this.speed > 9) {
        this.turnChain += 1;
        this.speed += 1.1;
        if (this.turnChain >= 3) {
          sportGoals.hit("flow");
          const pts = 20 * Math.min(10, this.turnChain);
          this.score += pts;
          this.showCallout((this.snowDepthCm > 55 ? "POWDER-FLOW ×" : "FLOW ×") + this.turnChain + "  +" + pts);
        }
      } else if (this.turnGap >= 0.6) this.turnChain = 0;
      this.turnSide = side;
      this.turnHeld = 0;
      this.turnGap = 0;
    }
    if (this.turnGap > 1.2) this.turnChain = 0;
  }

  private runAt = 0;
  // (a bump that throws the rider up does not carry them out, only a jump of their own does)
  private boards: { route: SkiRunRoute; there: Uint8Array }[] = [];
  private boardsRevision = -1;
  private boardRest = 0;

  /** Boards of every run nearby: riding from one lift over to the next meets those of the neighbour. */
  private readBoards(): void {
    const city = this.city!;
    if (city.revision === this.boardsRevision) return;
    this.boardsRevision = city.revision;
    const routes = cellsWith(city.services, ServiceKind.SkiLift).flatMap((cell) => liftRuns(city, cell));
    this.boards = routes.map((route) => ({ route, there: runBoards(city, route, routes) }));
  }

  private grindBoard: { route: SkiRunRoute; there: Uint8Array; way: 1 | -1; along: number; dir: 1 | -1 } | null = null;

  /** Top of the boards at `along`, straight from end to end like the boards themselves. */
  private boardTop(route: SkiRunRoute, way: number, along: number): number {
    const { side, step, height } = RUN_BOARDS;
    const from = Math.floor(along / step) * step;
    const a = pistePoint(route, from, way * side);
    const b = pistePoint(route, from + step, way * side);
    const low = this.snowAt(a.x, a.z);
    return low + (this.snowAt(b.x, b.z) - low) * ((along - from) / step) + height + 0.06;
  }

  /** Coming down on the padded rim after a jump: slide along it. */
  /** Jumped right beside the boards: they do not push away until this jump is over. */
  private reaching = false;

  /** A jump beside the boards lands on their rim, unless the rider steers away. */
  private reachBoard(): void {
    this.reaching = false;
    if (this.pipeAir) return;
    const { side, step, height } = RUN_BOARDS;
    const steer = this.scriptSteer ?? (this.stickSteer || (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0));
    for (const { route, there } of this.boards) {
      const near = pisteNear(route, this.x, this.z);
      const gap = side - near.dist;
      if (gap < -0.4 || gap > 3.2) continue;
      const mid = pistePoint(route, near.along);
      const right = pistePoint(route, near.along, 1);
      const rx = right.x - mid.x;
      const rz = right.z - mid.z;
      const way = (this.x - mid.x) * rx + (this.z - mid.z) * rz > 0 ? 1 : -1;
      if (!there[Math.floor(near.along / step) * 2 + (way > 0 ? 1 : 0)]) continue;
      const ox = rx * way;
      const oz = rz * way;
      const along = Math.abs(this.vx * rz - this.vz * rx);
      if (along < 5) continue;
      const toward = (Math.cos(this.yaw) * ox - Math.sin(this.yaw) * oz) * steer;
      const out = this.vx * ox + this.vz * oz;
      if (toward < -0.3 || (toward < 0.2 && out < 1 && this.boardRest <= 0)) continue;
      // Seconds until the board comes down on the rim, seen from the snow that falls away below
      const up = this.vy - this.groundVy;
      const spare = up * up - 2 * GRAVITY * height;
      if (spare <= 0) continue;
      const time = (up + Math.sqrt(spare)) / GRAVITY;
      const push = Math.max(0, gap) / time - out;
      this.vx += ox * push;
      this.vz += oz * push;
      this.reaching = true;
      return;
    }
  }

  private catchBoard(): boolean {
    if (!this.airborne || !this.popped || this.vy > 1.5 || this.grinding || this.grindCooldown > 0 || this.crashTimer > 0 || this.pipeAir) return false;
    const { side, step } = RUN_BOARDS;
    for (const { route, there } of this.boards) {
      const near = pisteNear(route, this.x, this.z);
      if (Math.abs(near.dist - side) > 1.4) continue;
      const mid = pistePoint(route, near.along);
      const down = pisteDownYaw(route, near.along);
      const way = (this.x - mid.x) * -Math.cos(down) + (this.z - mid.z) * Math.sin(down) > 0 ? 1 : -1;
      if (!there[Math.floor(near.along / step) * 2 + (way > 0 ? 1 : 0)]) continue;
      const along = this.vx * Math.sin(down) + this.vz * Math.cos(down);
      if (Math.abs(along) < 3 || Math.abs(along) < Math.hypot(this.vx, this.vz) * 0.5) continue;
      const over = this.y - this.boardTop(route, way, near.along);
      if (over > 0.35 || over < -0.75) continue;
      this.grindBoard = { route, there, way, along: near.along, dir: along > 0 ? -1 : 1 };
      this.grinding = true;
      this.grindObs = null;
      this.grindTime = 0;
      this.airborne = false;
      this.vy = 0;
      this.combo += 1;
      this.trickLabel = "BANDEN-GRIND";
      this.showCallout(this.trickLabel);
      this.moves.start("50-50");
      this.grindSide = -way * this.grindBoard.dir;
      playSfx("click");
      return true;
    }
    return false;
  }

  private stepBoardGrind(dt: number): void {
    const board = this.grindBoard!;
    const { route, there, way, dir } = board;
    const { side, step } = RUN_BOARDS;
    this.grindTime += dt;
    const from = pistePoint(route, board.along, way * side);
    const fromY = this.boardTop(route, way, board.along);
    const pace = Math.max(6, this.speed);
    // Metres along the boards are longer or shorter than along the middle of a bend
    const ahead = pistePoint(route, board.along + dir * 0.5, way * side);
    board.along += (dir * pace * dt) / Math.max(0.4, Math.hypot(ahead.x - from.x, ahead.z - from.z) / 0.5);
    const cell = Math.floor(board.along / step);
    const on = board.along > 0 && Boolean(there[cell * 2 + (way > 0 ? 1 : 0)]);
    const at = pistePoint(route, board.along, way * side);
    const y = on ? this.boardTop(route, way, board.along) : fromY;
    const gone = Math.hypot(at.x - from.x, at.z - from.z) || 1e-3;
    const rise = Math.max(-1, Math.min(1, (y - fromY) / gone));
    // Slide over to the middle of the rim instead of jumping there
    const pull = Math.min(1, dt * 12);
    this.x = from.x + (this.x - from.x) * (1 - pull) + (at.x - from.x);
    this.z = from.z + (this.z - from.z) * (1 - pull) + (at.z - from.z);
    this.y += (y - this.y) * Math.min(1, dt * 22);
    const heading = Math.atan2(at.x - from.x, at.z - from.z);
    this.yaw += Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw)) * Math.min(1, dt * 14);
    this.speed = Math.max(6, Math.min(24, this.speed - (rise * 13 + 0.05 * this.speed) * dt));
    this.vx = Math.sin(heading) * this.speed;
    this.vz = Math.cos(heading) * this.speed;
    this.slopePitch += (-Math.atan(rise) - this.slopePitch) * Math.min(1, dt * 12);
    this.carveRoll = Math.sin(this.grindTime * 8) * 0.12;
    this.emitSpray(2, true);
    if (on) return;
    this.finishGrind(false);
    this.takeOff(Math.max(1.2, rise * this.speed));
    this.leaveBoard(board);
  }

  /** Off the boards: back onto the run, or out into the open when steering that way. */
  private leaveBoard({ route, way, along }: { route: SkiRunRoute; way: 1 | -1; along: number }): void {
    const down = pisteDownYaw(route, along);
    // To the right looking uphill = to the left riding down, and steering left counts positive
    const outX = -Math.cos(down) * way;
    const outZ = Math.sin(down) * way;
    const steer = this.scriptSteer ?? (this.stickSteer || (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0));
    const left = Math.cos(this.yaw) * outX - Math.sin(this.yaw) * outZ;
    const push = steer * left > 0.35 ? 4.2 : -4.2;
    this.vx += outX * push;
    this.vz += outZ * push;
    this.popped = true;
  }

  /** From the run the boards push back: at a flat angle along them, straight on with a real bounce. From outside a hop over. */
  private hitBoards(fromX: number, fromZ: number, dt: number): void {
    this.boardRest = Math.max(0, this.boardRest - dt);
    if (!this.airborne) this.reaching = false;
    if (this.grinding || this.reaching || this.pipeRide || this.sinkTimer > 0) return;
    const { side, step, height } = RUN_BOARDS;
    for (const { route, there } of this.boards) {
      const own = route.liftCell === this.route!.liftCell && (route.run ?? 0) === (this.route!.run ?? 0);
      const near = pisteNear(route, this.x, this.z, own ? this.runAt : undefined);
      if (near.dist < side - 1.6 || near.dist > side + 3) continue;
      const k = Math.min(there.length / 2 - 1, Math.max(0, Math.floor(near.along / step)));
      const right = pistePoint(route, near.along, 1);
      const mid = pistePoint(route, near.along, 0);
      const rx = right.x - mid.x;
      const rz = right.z - mid.z;
      const now = (this.x - mid.x) * rx + (this.z - mid.z) * rz;
      const was = (fromX - mid.x) * rx + (fromZ - mid.z) * rz;
      const way = Math.sign(now);
      if (!there[k * 2 + (way > 0 ? 1 : 0)] || this.y > this.snowAt(this.x, this.z) + (this.airborne && !this.popped ? CATCH : height)) continue;
      const edge = side - 0.45;
      const out = (this.vx * rx + this.vz * rz) * way;
      if (was * way > side && now * way <= side + 0.45 && out < 0) {
        if (!this.airborne) this.takeOff(4.6);
        else this.vy = Math.max(this.vy, 3.4);
        continue;
      }
      if (was * way > side || now * way < edge) continue;
      const back = now * way - edge;
      this.x -= rx * way * back;
      this.z -= rz * way * back;
      if (out <= 0) continue;
      // Soft pads: most of the push comes back, the speed along the boards stays
      const bounce = out * (out > 3 ? 1.55 : 1.05);
      this.vx -= rx * way * bounce;
      this.vz -= rz * way * bounce;
      const left = Math.hypot(this.vx, this.vz);
      if (left > 0.8) {
        const heading = Math.atan2(this.vx, this.vz);
        this.settleYaw += Math.atan2(Math.sin(this.yaw - heading), Math.cos(this.yaw - heading));
        this.yaw = heading;
      }
      this.speed = Math.min(this.speed, Math.max(left, 3));
      if (this.boardRest <= 0 && out > 2) {
        this.boardRest = 0.4;
        playSfx("click");
        this.powder?.burst(this.x, this.y + 0.4, this.z, -rx * way * 2 + this.vx * 0.3, -rz * way * 2 + this.vz * 0.3, 10, 1.8);
      }
    }
  }


  private dropJumps(): void {
    if (!this.jumpGroup) return;
    this.scene?.remove(this.jumpGroup);
    this.jumpGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.jumpGroup = null;
  }

  /** Kickers and gates of one run. */
  private dressRun(city: CityState, route: SkiRunRoute): void {
    this.shovelled = planSnowJumps(city, route, this.obstacles);
    this.jumpGroup = buildSnowJumps(city, this.shovelled);
    this.jumps = [...this.shovelled, ...builtKickers(this.obstacles)];
    this.gates = planSnowGates(city, route);
    this.jumpGroup.add(buildSnowGates(city, this.gates));
  }

  /** Turned off onto another run: from here on its gates, its kickers and its goal count. */
  private changeRun(): void {
    const { city, route, scene } = this;
    if (!city || !route || !scene || this.busy || this.airborne || this.grinding || this.runDone || pisteNear(route, this.x, this.z).dist < 13) return;
    // The lift stays the one the rider came up with
    const next = this.boards.map((board) => board.route).find((other) => other.liftCell === route.liftCell && (other.run ?? 0) !== (route.run ?? 0) && pisteNear(other, this.x, this.z).dist < 7);
    if (!next) return;
    this.route = next;
    this.runAt = pisteNear(next, this.x, this.z).along;
    this.dropJumps();
    this.dressRun(city, next);
    scene.add(this.jumpGroup!);
    this.gatesHit = this.gateRow = 0;
    const passed = this.gates.findIndex((gate) => pisteNear(next, gate.x, gate.z).along < this.runAt - 6);
    this.nextGate = passed < 0 ? this.gates.length : passed;
    this.showCallout(`PISTE ${(next.run ?? 0) + 1}`);
  }

  /** Metres left on the run. Follows the rider, so a neighbouring bend is not mistaken for this one. */
  private alongRun(): number {
    let near = pisteNear(this.route!, this.x, this.z, this.runAt);
    if (near.dist > 24) near = pisteNear(this.route!, this.x, this.z);
    return (this.runAt = near.along);
  }

  /** Slalom gates: every one in a row is worth more and gives a push. */
  private checkGates(fromX: number, fromZ: number): void {
    const gate = this.gates[this.nextGate];
    if (!gate || this.runDone) return;
    const passed = passGate(gate, fromX, fromZ, this.x, this.z);
    if (passed === 0) return;
    this.nextGate += 1;
    if (passed < 0) {
      this.gateRow = 0;
      return;
    }
    this.gatesHit += 1;
    sportGoals.hit("gate");
    this.gateRow += 1;
    const pts = 60 + 30 * Math.min(8, this.gateRow - 1);
    this.score += Math.round(pts * this.pointFactor);
    if (!this.airborne) this.speed += 1.4;
    this.showCallout("TOR " + this.gatesHit + (this.gateRow > 1 ? " · " + this.gateRow + " IN FOLGE" : "") + "  +" + pts);
    playSfx("click");
  }

  /** Hot chocolate from the ski bar. */
  private get pointFactor(): number {
    return this.opts.treat === "kakao" ? 1.25 : 1;
  }

  /** Little summary at the valley station. */
  private checkRunDone(): void {
    const r = this.route;
    if (!r || this.runDone || this.tow.on || !this.timedRun || this.runTime < 3) return;
    if (this.alongRun() > Math.max(12, r.path.length * 0.03)) return;
    this.runDone = true;
    if (this.gates.length > 2 && this.gatesHit === this.gates.length) {
      this.score += Math.round(500 * this.pointFactor);
    }
    const time = this.runTime;
    const key = "cityline-abfahrt2:" + (this.city?.gen?.seed ?? 0) + ":" + r.liftCell + (r.run ? "." + r.run : "");
    let best = 0;
    try {
      best = Number(localStorage.getItem(key)) || 0;
      if (best < 3) best = 0;
      if (!best || time < best) localStorage.setItem(key, time.toFixed(1));
    } catch {
      // storage full or blocked
    }
    const clock = (sec: number): string => sec.toFixed(1).replace(".", ",") + " s";
    const record = best > 0 && time < best;
    this.showCallout((record ? "NEUE BESTZEIT " : "IM ZIEL · ") + clock(time) + (best > 0 && !record ? " (Bestzeit " + clock(best) + ")" : "")
      + (this.gates.length > 0 ? " · " + this.gatesHit + " von " + this.gates.length + " Toren" : "") + " · " + Math.round(this.score) + " Punkte");
    this.calloutTimer = 5;
    playSfx("achievement");
  }

  private showCallout(text: string): void {
    this.calloutText = text;
    this.calloutTimer = 1.6;
    if (this.calloutEl) {
      this.calloutEl.textContent = text;
      this.calloutEl.classList.add("show");
    }
  }

  private finishGrind(poppedOff: boolean): void {
    if (!this.grinding) return;
    const pts = Math.round(140 + this.grindTime * 190);
    this.pendingPoints += pts;
    this.grindsDone += 1;
    sportGoals.hit("grind");
    sportGoals.tried(...this.moves.names);
    if (!poppedOff) sportGoals.landed();
    this.grinding = false;
    this.grindObs = null;
    this.grindBoard = null;
    this.grindCooldown = 0.45;
    this.grindTime = 0;
    if (!poppedOff) {
      this.bankCombo("SAUBERER GRIND");
    }
  }

  private bankCombo(reason: string): void {
    if (this.pendingPoints <= 0) return;
    const mult = Math.max(1, this.combo) * this.pointFactor;
    const awarded = Math.round(this.pendingPoints * mult);
    this.score += awarded;
    this.tricksLanded += 1;
    sportGoals.points(this.score);
    this.showCallout(reason + " +" + awarded);
    this.pendingPoints = 0;
    this.combo = 0;
    playSfx("goal");
  }

  step(dt: number): void {
    if (!this.active || !this.city || !this.camera || !this.route) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.charge >= 0) {
      if (this.busy) this.charge = -1;
      else this.charge += safeDt;
    }
    if (this.grindCooldown > 0) this.grindCooldown = Math.max(0, this.grindCooldown - safeDt);

    // Building or switching a cannon changes the piste: look at the whole city twice a second, not every frame
    this.cityScan -= safeDt;
    if (this.cityScan <= 0) {
      this.cityScan = 0.5;
      this.obstacles = snowObstacles(this.city);
      this.pipes = builtPipes(this.obstacles);
      this.jumps = [...this.shovelled, ...builtKickers(this.obstacles)];
      this.sprays = activeSnowCannonSprays(this.city);
      this.readBoards();
      this.changeRun();
    }

    // 1. Optional skippable chairlift ride up to the summit (player seated inside real chair!)
    if (this.ridingLift) {
      const rope = this.rope!;
      this.liftProgress += (safeDt * this.liftPace) / rope.length;
      this.shareChair(safeDt);
      loopSound("lift", 0.8, 0.5);
      const mast = Math.floor((this.liftProgress * rope.length) / 38);
      if (mast !== this.lastMast) {
        if (mast > 0 && this.liftProgress < 1) playSound("liftMast", 0.8);
        this.lastMast = mast;
      }
      if (this.lift.id === LIFT_DRAG) {
        this.rideDragLift(safeDt, rope);
        return;
      }
      if (this.lift.id === LIFT_TRAM) rope.shuttle(Math.min(1, this.liftProgress) * rope.length * 0.9999, 1, this.ropeSpot);
      else rope.place(Math.min(1, this.liftProgress) * rope.length * 0.9999, this.ropeSpot);
      playerSeat.cell = this.route.liftCell;
      playerSeat.along = Math.min(1, this.liftProgress) * rope.length;
      playerSeat.root = this.root;
      this.x = this.ropeSpot.x;
      this.z = this.ropeSpot.z;
      this.y = this.ropeSpot.y - (this.lift.id === LIFT_TRAM ? TRAM_FLOOR_DROP : LIFT_ROPE_ABOVE);
      this.yaw = this.ropeSpot.yaw;
      this.speed = 6.5;
      this.root.position.set(this.x, this.y, this.z);
      // Gentle natural chair sway along the cable
      const sway = Math.sin(this.liftProgress * 18) * 0.035;
      this.root.rotation.set(sway, this.yaw, 0);
      this.boardPivot.rotation.set(0, 0, 0);
      this.rider?.update(safeDt, { mode: "seated", boardY: this.y, lean: 0, roll: 0, speed: 0, airborne: false });
      this.updateCamera(safeDt);
      this.updateHud();
      this.emitLift();
      if (this.liftProgress >= 1) {
        this.resetToSummit();
      }
      return;
    }

    // 2. Gather steer & throttle input (keyboard, sticks, controller, script)
    this.readPad();
    this.stickInAir();
    let steer = this.scriptSteer !== null ? this.scriptSteer : this.stickSteer;
    if (this.scriptSteer === null) {
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer += 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer -= 1;
    }
    steer = Math.max(-1, Math.min(1, steer));

    let throttle = this.scriptThrottle !== null ? this.scriptThrottle : this.stickThrottle;
    if (this.scriptThrottle === null) {
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttle += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttle -= 1;
    }
    throttle = Math.max(-1, Math.min(1, throttle));
    if (this.crashTimer > 0) {
      // Slide out, then get back up
      this.crashTimer -= safeDt * (this.opts.treat === "skiwasser" ? 1.7 : 1);
      steer = 0;
      throttle = 0;
      this.speed = Math.max(0.6, this.speed * Math.exp(-safeDt * 2.4));
      if (this.crashTimer > CRASH_SEC * (1 - CRASH_ROLL) && Math.random() < 0.6) this.powder?.burst(this.x, this.y + 0.2, this.z, this.vx * 0.4, this.vz * 0.4, 1, 1.8);
      if (this.crashTimer <= 0) {
        this.crashTimer = 0;
        this.trickLabel = "";
        if (this.snowDepthCm >= 15) this.speed = Math.max(6, this.speed);
        this.showCallout("WEITER GEHT'S!");
      }
    }

    // Local snow depth (in meters) drives glide, carving grip, spray, and bare-ground braking!
    const bareGroundY = sampleLiveTerrainHeight(this.city, this.x, this.z);
    const snowMeters = this.overWater() ? 0 : snowUnder(this.city, this.x, this.z, bareGroundY, this.sprays);
    this.snowDepthCm = snowMeters * 100;
    const onGoodSnow = snowMeters >= 0.15;
    const onThinSnow = snowMeters >= 0.03 && snowMeters < 0.15;
    const onBareGround = snowMeters < 0.03;
    const snowFactor = onBareGround ? 0.12 : onThinSnow ? 0.48 : Math.min(1.05, 0.72 + snowMeters * 0.25);
    if (onGoodSnow && !this.airborne) this.safe = { x: this.x, z: this.z };
    if (this.noSnowHintCooldown > 0) this.noSnowHintCooldown = Math.max(0, this.noSnowHintCooldown - safeDt);

    // 3. Water, then grinding on Rail or Funbox
    if (this.sinkTimer > 0) {
      this.stepSinking(safeDt);
    } else if (this.grinding && this.grindObs) {
      this.grindTime += safeDt;
      const axisX = Math.sin(this.grindObs.yaw) * this.grindDir;
      const axisZ = Math.cos(this.grindObs.yaw) * this.grindDir;
      // Uphill costs speed, downhill gives some
      const grindSpeed = Math.max(9, this.speed - this.grindObs.rise * this.grindDir * 9 * safeDt);
      this.x += axisX * grindSpeed * safeDt;
      this.z += axisZ * grindSpeed * safeDt;
      const along = (this.x - this.grindObs.x) * axisX + (this.z - this.grindObs.z) * axisZ;
      // Slide on to the middle of the bar instead of riding along beside it
      const pull = Math.min(1, safeDt * 14);
      this.x += (this.grindObs.x + axisX * along - this.x) * pull;
      this.z += (this.grindObs.z + axisZ * along - this.z) * pull;
      this.y = this.grindObs.y + GRIND_TOP + along * this.grindDir * this.grindObs.rise;
      this.yaw = Math.atan2(axisX, axisZ);
      this.speed = grindSpeed;
      this.vx = axisX * grindSpeed;
      this.vz = axisZ * grindSpeed;
      this.carveRoll = Math.sin(this.grindTime * 8) * 0.14;
      this.emitSpray(2, true);

      if (along > this.grindObs.len / 2) {
        // Rails and boxes set end to end are one long line
        const next = nextGrind(this.obstacles, this.grindObs, this.grindDir);
        if (next) {
          this.grindObs = next.obstacle;
          this.grindDir = next.dir;
          this.combo += 1;
          this.pendingPoints += 80;
          playSfx("click");
        } else {
          this.vy = this.grindObs.rise * this.grindDir * grindSpeed;
          this.finishGrind(false);
          this.airborne = true;
          this.airTime = 0;
        }
      }
    } else if (this.grinding && this.grindBoard) {
      this.stepBoardGrind(safeDt);
    } else if (this.pipeRide) {
      this.stepHalfpipe(safeDt, steer, throttle);
    } else {
      // 4. Downhill terrain gravity + carving physics
      const eps = 1.4;
      const hL = sampleLiveTerrainHeight(this.city, this.x - eps, this.z);
      const hR = sampleLiveTerrainHeight(this.city, this.x + eps, this.z);
      const hU = sampleLiveTerrainHeight(this.city, this.x, this.z - eps);
      const hD = sampleLiveTerrainHeight(this.city, this.x, this.z + eps);
      const gradX = (hR - hL) / (eps * 2);
      const gradZ = (hD - hU) / (eps * 2);

      // Carving turn rate
      const turnRate = (this.airborne ? (this.stickSpin ? 0 : 1.55) : 2.35 * snowFactor * this.kit.turn) * steer;
      this.yaw += turnRate * safeDt;

      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);

      if (!this.airborne) {
        // Gravity along actual terrain slope + piste flow assist + real snow-dependent surface friction
        const downSlope = -(gradX * fwdX + gradZ * fwdZ);
        const runYaw = pisteDownYaw(this.route, this.alongRun());
        const valleyAlign = fwdX * Math.sin(runYaw) + fwdZ * Math.cos(runYaw);
        const pisteAssist = onBareGround ? 0 : Math.max(0, valleyAlign) * (onThinSnow ? 1.6 : 3);
        const gravAccel = downSlope * (onBareGround ? 7.5 : onThinSnow ? 14 : 16) + pisteAssist;
        const tuckAccel = throttle > 0 ? throttle * (onBareGround ? 1.2 : onThinSnow ? 4 : 5) : 0;
        const brakeDecel = throttle < 0 ? Math.abs(throttle) * 19 : 0;
        const carveDrag = Math.abs(steer) * (1.9 + (1 - Math.min(1, snowFactor)) * 2.6);
        const fast = this.kit.speed * (snowMeters > 0.55 ? this.kit.powder : 1);
        const glide = fast * fast;
        const surfaceDrag = onBareGround
          ? 10.5 + this.speed * 1.45
          : onThinSnow
            ? 4.4 + this.speed * 0.36
            // The air holds back more the faster it gets: a run lasts, crouching pays off
            : (0.06 * this.speed + 0.028 * this.speed * this.speed) / glide;

        this.speed += (gravAccel + tuckAccel - brakeDecel - carveDrag - surfaceDrag) * safeDt;
        // On snow the board starts gliding by itself, braking brings it to a stop
        const minSpeed = this.tow.on || onBareGround || throttle < -0.3 ? 0 : Math.min(onThinSnow ? 1.2 : 4.2, this.speed + 7 * safeDt);
        this.topSpeed = Math.max(this.topSpeed, this.speed);
        this.linkTurns(steer, safeDt);
        this.speed = this.crashTimer > 0 ? Math.min(this.speed, 14) : Math.max(minSpeed, Math.min(onBareGround ? 14 : 24 * fast, this.speed));
        if (onBareGround && this.speed < 0.35 && throttle <= 0.2) this.speed = 0;

        if (this.noSnowHintCooldown <= 0 && (onBareGround || onThinSnow) && this.speed > 5) {
          this.showCallout(onBareGround ? "KEIN SCHNEE – DU WIRST LANGSAM" : "WENIG SCHNEE – DU WIRST LANGSAM");
          this.noSnowHintCooldown = 5;
        }

        // Subtle lateral edge drift when carving hard
        const targetVx = fwdX * this.speed;
        const targetVz = fwdZ * this.speed;
        const grip = Math.min(1, safeDt * (5.2 + snowFactor * 4.2));
        this.vx += (targetVx - this.vx) * grip;
        this.vz += (targetVz - this.vz) * grip;

        const targetRoll = this.speed < 0.5 ? 0 : -steer * (0.48 + Math.min(0.22, this.speed * 0.008));
        this.carveRoll += (targetRoll - this.carveRoll) * Math.min(1, safeDt * 10);
        // (nose and tail are laid on the snow below, after the move)
        const sideSlope = gradX * fwdZ - gradZ * fwdX;
        this.bankRoll += (Math.max(-0.4, Math.min(0.4, Math.atan(sideSlope) * 0.7)) - this.bankRoll) * Math.min(1, safeDt * 9);

        // Emit white snow spray on snow, or dark dirt/grass scrape particles when grinding to a halt on bare ground!
        const sprayIntensity = Math.abs(steer) * 0.9 + (throttle < 0 ? 1.1 : 0.18);
        if (onBareGround && this.speed > 1.2) {
          this.emitSpray(2, false, true);
        } else if (onThinSnow && sprayIntensity > 0.25 && this.speed > 3.5) {
          this.emitSpray(2, false, Math.random() < 0.45);
        } else if (onGoodSnow && sprayIntensity > 0.25 && this.speed > 5.5) {
          const count = Math.min(6, Math.ceil(sprayIntensity * 3.4 * Math.min(1, snowFactor)));
          this.emitSpray(count, false);
          // Deep snow: soft plume from the loaded edge
          const plume = Math.abs(steer) * Math.min(1, this.speed / 16) * Math.min(1, snowMeters);
          if (plume > 0.2 && Math.random() < plume * 1.4) {
            const out = -Math.sign(steer) * 2.2;
            this.powder?.burst(this.x - fwdX * 0.5, this.y + 0.15, this.z - fwdZ * 0.5, this.vx * 0.35 + fwdZ * out, this.vz * 0.35 - fwdX * out, 1 + Math.round(plume), 1.3 + plume);
          }
        }
      } else {
        this.airTime += safeDt;
        this.vy -= GRAVITY * safeDt;
        this.carveRoll *= 1 - Math.min(1, safeDt * 4);
        this.bankRoll *= 1 - Math.min(1, safeDt * 3);
        const before = this.spin.halfTurns;
        this.spin.step(safeDt * this.kit.spin);
        this.flip.step(safeDt * this.kit.spin);
        if (this.spin.halfTurns > before && this.spin.halfTurns > 0) {
          this.trickLabel = spinLabel(this.spin.halfTurns);
          this.showCallout(this.trickLabel);
        }
      }

      this.pullTow(safeDt, steer, this.airborne ? "air" : "ground");

      // Advance world position & keep inside island bounds
      const halfWorld = (this.city.width * CELL_SIZE) / 2 - CELL_SIZE * 2;
      const fromX = this.x;
      const fromZ = this.z;
      this.x = Math.max(-halfWorld, Math.min(halfWorld, this.x + this.vx * safeDt));
      this.z = Math.max(-halfWorld, Math.min(halfWorld, this.z + this.vz * safeDt));
      this.checkGates(fromX, fromZ);
      this.checkGroomer(fromX, fromZ);
      this.hitPipeWall(fromX, fromZ);
      if (!this.catchBoard()) this.hitBoards(fromX, fromZ, safeDt);
      // Beside the halfpipe its walls must not lift nose or tail
      const onPipe = pipeHeight(this.pipes, this.x, this.z) > -Infinity;
      const pipe = this.crashTimer <= 0 ? pipeAt(this.pipes, this.x, this.z) : null;
      const rest = pipe ? { y: this.heightAt(this.x, this.z), pitch: this.slopePitch } : restBoard(onPipe ? this.heightAt : this.snowAt, this.x, this.z, this.yaw, BOARD_HALF);
      if (this.airborne) {
        this.y += this.vy * safeDt;
        // Reach for the landing: the board turns parallel to the slope before it touches down
        const fall = Math.max(0.5, -this.vy);
        const time = Math.max(0, this.y - rest.y) / fall;
        const reach = this.vy < 2 ? 1 - Math.min(1, time / 0.75) : 0;
        const free = Math.max(-0.16, Math.min(0.24, -this.vy * 0.018));
        if (!this.pipeAir) this.slopePitch += (free + (rest.pitch - free) * reach - this.slopePitch) * Math.min(1, safeDt * (6 + reach * 16));
        if (this.pipeAir) this.pipeTop = Math.max(this.pipeTop, this.y);
        if (this.y <= rest.y && pipe) {
          this.dropIntoPipe(pipe, true);
        } else if (this.y <= rest.y) {
          this.pipeAir = false;
          // Speed into the slope, not the plain fall speed: a steep landing is soft
          const slopeVy = -Math.tan(rest.pitch) * Math.hypot(this.vx, this.vz);
          const hit = slopeVy - this.vy;
          this.y = rest.y;
          this.vy = 0;
          this.groundVy = slopeVy;
          this.slopePitch = rest.pitch;
          this.airborne = false;
          this.land(hit);
        }
      } else if (pipe) {
        this.dropIntoPipe(pipe, false);
      } else if (rest.y < this.y - 0.8 - Math.abs(this.groundVy) * safeDt * 2) {
        // Off the edge of a deck
        this.takeOff(0);
      } else {
        const rise = (rest.y - this.y) / safeDt;
        // Over a lip the ground drops away faster than the rider falls: take off by yourself
        const look = 0.24;
        const aheadY = this.heightAt(this.x + this.vx * look, this.z + this.vz * look);
        const fallY = this.y + this.groundVy * look - GRAVITY * 0.5 * look * look;
        if (this.crashTimer <= 0 && this.speed > 9 && fallY - aheadY > 0.5 && rest.y < this.y + this.groundVy * safeDt + 0.02) {
          // Crouched on the lip: stretching at the right moment gives a much higher jump
          const pop = this.charge >= 0 ? 0.35 + Math.min(1, this.charge / 0.5) * 0.65 : this.board.knees ? 0.35 : 0;
          this.charge = -1;
          this.takeOff(Math.min(13, this.groundVy + 1.2 + this.speed * 0.05) + pop * 4.2);
          this.popped = pop > 0.35;
          const park = this.obstacles.some((o) => o.kind === ServiceKind.FunparkKicker && Math.hypot(o.x - this.x, o.z - this.z) < 6);
          if (park) {
            this.combo += 1;
            this.pendingPoints += 240;
          }
          if (pop > 0.6) this.showCallout("PERFEKTER ABSPRUNG!");
          else if (park) this.showCallout("KICKER!");
          this.y += this.vy * safeDt;
        } else {
          this.y = rest.y;
          this.groundVy += (Math.max(-26, Math.min(20, rise)) - this.groundVy) * Math.min(1, safeDt * 14);
          this.slopePitch += (rest.pitch - this.slopePitch) * Math.min(1, safeDt * 22);
        }
      }

      // 5. Water ends the ride, otherwise check Funpark Obstacles (Kicker, Pipe, Rail, Funbox)
      if (!this.airborne && this.overWater()) this.sink();
      else if (this.speed > 3) this.checkFunparkInteractions();
    }

    if (this.pipeRide) this.dropTow("SEIL LOS!");
    else if (this.grinding) this.pullTow(safeDt, 0, "rail");

    // 6. Animate airborne trick rotation
    if (this.trickKind === "grab") {
      this.trickTimer += safeDt;
      if (this.grabHeld && this.airborne) this.pendingPoints += safeDt * 260;
      if ((!this.grabHeld && this.trickTimer > 0.4) || !this.airborne) this.trickKind = null;
    }
    this.grabPitch += ((this.trickKind === "grab" ? -0.16 : 0) - this.grabPitch) * Math.min(1, safeDt * 9);
    if (!this.runDone && !this.ridingLift) this.runTime += safeDt;

    // 7. Update 3D snowboarder transform & particles
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(0, this.yaw, 0);
    // The right stick turns the board under the feet: in the air and on rails
    const push = (this.keys.has("KeyL") ? 1 : 0) - (this.keys.has("KeyJ") ? 1 : 0) || this.board.x;
    if (this.grinding) {
      this.grindSpin.step(safeDt, grindStick(-this.steerInput(), push));
      this.turn.angle = this.grindSpin.angle;
    } else {
      this.grindSpin.reset();
      this.turn.step(safeDt, this.airborne ? push : 0);
    }
    if (this.airborne && Math.abs(this.turn.angle) > 0.9) {
      if (this.shifty <= 0.25 && this.shifty + safeDt > 0.25) this.showCallout("SHIFTY");
      this.shifty += safeDt;
    }
    const lean = this.grinding ? this.rideStick() : 0;
    this.weight += (lean - this.weight) * Math.min(1, safeDt * 10);
    if (this.grinding) {
      if (this.grindSpin.take360()) {
        this.combo += 1;
        this.pendingPoints += 250;
        this.showCallout("360 SLIDE +250");
      }
      const change = this.moves.step(safeDt, grindName(this.turn.angle, lean, this.grindSide * this.turn.angle > 0, false));
      if (change) {
        this.trickLabel = (this.kit.kind === "board" ? change.name : change.name.replace(/(board|lip)slide/i, "Railslide")).toUpperCase();
        if (change.fresh) {
          this.combo += 1;
          this.pendingPoints += 90;
        }
        this.showCallout(this.trickLabel + (change.fresh ? " +90" : ""));
        playSfx("click");
      }
    }
    this.settleYaw *= Math.exp(-safeDt * 9);
    const turned = this.stanceYaw + this.settleYaw + this.spin.angle + this.turn.angle;
    // The roll belongs to the world edge, so it flips sign when the rider stands the other way round
    const facing = Math.cos(turned);
    const roll = (this.carveRoll + this.bankRoll) * facing;
    let tumble = 0;
    if (this.crashTimer > 0) {
      const c = 1 - this.crashTimer / CRASH_SEC;
      const lying = Math.PI * 2 + 1.36;
      if (c < CRASH_ROLL) {
        const k = c / CRASH_ROLL;
        tumble = lying * (1 - (1 - k) * (1 - k));
        this.root.position.y += Math.sin(k * Math.PI) * 0.85 + 0.2 * k;
      } else {
        // Flat on the side for a moment, then a push with the arms and back on the feet
        const up = Math.max(0, (c - CRASH_LIE) / (1 - CRASH_LIE));
        const e = up * up * (3 - 2 * up);
        tumble = lying + (Math.PI * 2 - lying) * e;
        this.root.position.y += 0.2 * (1 - e);
      }
      tumble *= this.crashDir;
    }
    const pitch = this.slopePitch + this.grabPitch - this.flip.angle;
    this.pipeEase *= Math.exp(-safeDt * 14);
    this.root.position.y += this.pipeEase;
    if (!this.grinding && !this.pipeRide && !this.pipeAir && this.crashTimer <= 0 && this.sinkTimer <= 0) {
      // Whatever the pose: neither nose, tail nor the riding edge goes into the snow
      const s0 = Math.sin(this.yaw + turned) * BOARD_HALF;
      const c0 = Math.cos(this.yaw + turned) * BOARD_HALF;
      const drop = Math.sin(pitch) * BOARD_HALF * facing;
      const dipNose = this.heightAt(this.x + s0, this.z + c0) - (this.y - drop);
      const dipTail = this.heightAt(this.x - s0, this.z - c0) - (this.y + drop);
      const dip = Math.max(0, dipNose, dipTail);
      this.root.position.y += Math.min(0.9, dip) + Math.abs(Math.sin(roll)) * 0.1 + 0.03;
    }
    // On a rail the weight goes onto nose or tail: pressed when straight, slid on it when across
    const straight = Math.abs(facing);
    this.boardPivot.position.set(-this.weight * 0.42 * Math.sin(turned), Math.abs(this.weight) * 0.1 * straight, 0);
    this.boardPivot.rotation.set(pitch + this.weight * 0.2 * straight, turned + tumble * 0.35, roll + tumble);
    const held = this.tow.on && this.trickKind !== "grab" && !this.flip.active;
    if (this.tow.on) {
      const { x, y, z } = this.root.position;
      this.tow.handle(this.towHand, x, y, z);
      this.avatarRig!.updateWorldMatrix(true, false);
      this.avatarRig!.worldToLocal(this.towGrip.copy(this.towHand));
    }
    this.tow.draw(this.tow.on ? this.towHand : null);
    const eps2 = 2.2 + this.speed * 0.1;
    const aheadY = this.heightAt(this.x + Math.sin(this.yaw) * eps2, this.z + Math.cos(this.yaw) * eps2);
    const hereY = this.heightAt(this.x, this.z);
    this.rider?.update(safeDt, {
      mode: this.crashTimer > CRASH_SEC * (1 - CRASH_LIE) * 0.55 ? "crash" : "ride",
      boardY: this.y,
      // Only the part that differs from the current slope is a bump
      aheadRise: this.airborne || this.grinding ? 0 : aheadY - hereY + Math.tan(Math.max(-1, Math.min(1, this.slopePitch))) * eps2,
      lean: (-this.carveRoll / 0.66) * facing,
      roll,
      speed: Math.min(1, this.speed / 30),
      throttle,
      airborne: this.airborne,
      airTime: this.airTime,
      vy: this.vy,
      spinRate: this.airborne ? this.spin.rate : 0,
      flip: this.flip.active ? Math.max(0.01, this.flip.part) : 0,
      load: this.charge >= 0 ? Math.min(1, this.charge / 0.5) : this.board.knees && !this.airborne ? 1 : 0,
      grab: this.trickKind === "grab" ? "indy" : "none",
      grinding: this.grinding,
      across: this.turn.angle,
      switchStance: this.stanceYaw > 0.1,
      handle: held ? this.towGrip : null,
    });

    this.updateSpray(safeDt);
    const press = this.airborne || this.grinding || this.sinkTimer > 0 ? 0 : Math.min(1, 0.45 + Math.abs(this.carveRoll) * 0.9) * Math.min(1, this.snowDepthCm / 30);
    if (this.kit.kind === "board") this.track?.update(this.x, this.y, this.z, press, 0.24 + Math.abs(this.carveRoll) * 0.22, this.heightAt);
    else {
      const sx = Math.cos(this.yaw) * 0.17;
      const sz = -Math.sin(this.yaw) * 0.17;
      const wide = 0.1 + Math.abs(this.carveRoll) * 0.09;
      this.track?.update(this.x - sx, this.y, this.z - sz, press, wide, this.heightAt);
      this.track2?.update(this.x + sx, this.y, this.z + sz, press, wide, this.heightAt);
    }
    this.checkRunDone();
    this.updateCamera(safeDt);

    // 8. Update WebAudio carving + alpine wind + grind sound
    updateSnowboardAudio({
      speed: Math.min(1, this.speed / 30),
      carve: Math.min(1, Math.abs(steer) + (throttle < 0 ? 0.65 : 0)),
      airborne: this.airborne,
      grinding: this.grinding,
      snowDepth: this.snowDepthCm / 100,
    });

    // 9. Callout timer & HUD refresh
    if (this.calloutTimer > 0) {
      this.calloutTimer -= safeDt;
      if (this.calloutTimer <= 0 && this.calloutEl) {
        this.calloutEl.classList.remove("show");
      }
    }
    this.updateHud();

    this.pose = {
      x: this.x,
      y: this.y,
      z: this.z,
      yaw: this.yaw + turned + tumble * 0.35,
      pitch: Math.atan2(Math.sin(pitch * facing), Math.cos(pitch * facing)),
      roll: Math.atan2(Math.sin(roll + tumble), Math.cos(roll + tumble)),
      speed: this.speed,
      trick: this.trickLabel,
      grinding: this.grinding,
      airborne: this.airborne,
      lookSeed: this.lookSeed,
      kit: kitIndex(),
      ...(this.tow.on ? { tow: this.tow.sent } : {}),
    };
    // 10. Broadcast live pose for Multiplayer Runs (~15 Hz)
    const now = performance.now();
    if (this.opts.onPose && now - this.lastPoseEmitMs >= 65) {
      this.lastPoseEmitMs = now;
      this.opts.onPose({ playerId: this.opts.playerId ?? "", name: this.opts.playerName ?? "Spieler", ...this.pose, active: true });
    }
  }

  /** From the snow, the deck or the air onto the curve. */
  private dropIntoPipe(pipe: FunparkObstacle, landing: boolean): void {
    const air = this.airTime;
    const high = this.pipeTop;
    const fromWall = this.pipeAir;
    const ride = enterPipe(pipe, this.x, this.z, this.vx, this.vz, landing ? this.vy : null);
    const before = this.y;
    this.pipeRide = ride;
    this.pipeAir = false;
    const pose = pipePose(ride);
    this.pipeEase = Math.max(-1.2, Math.min(1.2, before - pose.y));
    this.y = pose.y;
    if (!landing) return;
    this.airborne = false;
    this.vy = 0;
    const top = pipePose({ ...ride, arc: 99 }).y;
    if (fromWall && high - top > 0.6) {
      this.combo += 1;
      this.pendingPoints += Math.round(120 + (high - top) * 90);
      this.showCallout(`${(high - top).toFixed(1).replace(".", ",")} M ÜBER DEM RAND`);
    }
    // Landing on the wall is soft by itself, only the turn of the board counts
    this.airTime = Math.min(air, 0.5);
    this.land(0);
  }

  private stepHalfpipe(dt: number, steer: number, throttle: number): void {
    const ride = this.pipeRide!;
    const state = stepPipe(ride, dt, steer, throttle);
    const pose = pipePose(ride);
    this.x = pose.x;
    this.z = pose.z;
    this.y = Math.max(pose.y, this.snowAt(pose.x, pose.z));
    this.vx = pose.vx;
    this.vz = pose.vz;
    this.groundVy = pose.vy;
    this.speed = Math.hypot(ride.va, ride.vs);
    if (this.speed > 0.4) {
      const heading = ride.pipe.yaw + Math.atan2(ride.vs, ride.va);
      // Rolling back down the wall: the rider keeps standing the same way and rides switch
      if (Math.cos(heading - this.yaw) < 0) this.stanceYaw = this.stanceYaw > 0.1 ? 0 : Math.PI;
      this.yaw = heading;
    }
    const towards = Math.sin(this.yaw - ride.pipe.yaw) * pose.side;
    this.slopePitch = -Math.asin(Math.max(-1, Math.min(1, Math.sin(pose.angle) * towards + ride.pipe.rise * Math.cos(this.yaw - ride.pipe.yaw))));
    this.bankRoll = pose.angle * Math.cos(this.yaw - ride.pipe.yaw) * pose.side;
    this.carveRoll += (-steer * 0.3 - this.carveRoll) * Math.min(1, dt * 10);
    if (this.speed > 4) this.emitSpray(1, false);
    if (state === "in") return;
    if (state === "out") {
      this.pipeRide = null;
      this.bankRoll = 0;
      const ground = this.snowAt(this.x, this.z);
      if (this.y > ground + 0.6) this.takeOff(pose.vy);
      else {
        this.pipeEase = this.y - ground;
        this.y = ground;
      }
      return;
    }
    // Over the coping: straight up. Crouched and stretched in time it goes much higher
    const pop = this.charge >= 0 ? 0.35 + Math.min(1, this.charge / 0.5) * 0.65 : 0;
    this.charge = -1;
    this.takeOff(Math.min(16, 1.5 + pose.vy * 1.15 + pop * 3.6));
    this.popped = pop > 0;
    if (pop > 0.6) this.showCallout("PERFEKTER ABSPRUNG!");
  }

  /** The outside of a halfpipe is solid: slide along it, or fall when it was a real crash. */
  private hitPipeWall(fromX: number, fromZ: number): void {
    if (this.pipes.length === 0) return;
    const push = Math.hypot(this.vx, this.vz) || 1;
    const nx = this.x + (this.vx / push) * 0.5;
    const nz = this.z + (this.vz / push) * 0.5;
    if (pipeHeight(this.pipes, nx, nz) - this.y < 1.05 || pipeHeight(this.pipes, fromX, fromZ) > this.y - 0.5) return;
    const pipe = this.pipes.reduce((a, b) => (Math.hypot(a.x - nx, a.z - nz) < Math.hypot(b.x - nx, b.z - nz) ? a : b));
    const face = pipeFace(pipe, fromX, fromZ);
    const into = -(this.vx * face.x + this.vz * face.z);
    this.x = fromX + face.x * 0.04;
    this.z = fromZ + face.z * 0.04;
    if (into <= 0) return;
    this.vx += face.x * into * 1.15;
    this.vz += face.z * into * 1.15;
    const left = Math.hypot(this.vx, this.vz);
    if (left > 0.8) this.yaw = Math.atan2(this.vx, this.vz);
    this.speed = Math.min(this.speed, left);
    if (into > 7 && this.crashTimer <= 0) this.crash();
    else if (into > 2) playSound("stepWood", 1.6);
  }

  private checkFunparkInteractions(): void {
    if (!this.airborne) this.leftRail.clear();
    for (const obs of this.obstacles) {
      if (this.leftRail.has(obs.cell)) continue;
      const dx = this.x - obs.x;
      const dz = this.z - obs.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 110) continue;

      if ((obs.kind === ServiceKind.FunparkRail || obs.kind === ServiceKind.FunparkBox) && !this.grinding && this.grindCooldown <= 0) {
        // Snap smoothly onto the rail/box axis!
        const axisX = Math.sin(obs.yaw);
        const axisZ = Math.cos(obs.yaw);
        const dot = this.vx * axisX + this.vz * axisZ;
        const along = (dx * axisX + dz * axisZ) * (dot >= 0 ? 1 : -1);
        const beside = Math.abs(dx * axisZ - dz * axisX);
        // Only from the end or the side in roughly its direction, with a good piece of it still ahead
        if (Math.abs(dot) < Math.hypot(this.vx, this.vz) * 0.5 || beside > 2.4 || along < -obs.len / 2 - 1.2 || along > obs.len / 2 - 1.5) continue;
        // Out of the air only on the way down and close above it
        if (this.y > obs.y + 7 || (this.airborne && (this.vy > 1 || this.y > obs.y + GRIND_TOP + 1.6 + Math.abs(obs.rise) * obs.len * 0.5))) continue;
        const wasAir = this.airborne;
        const spinDeg = wasAir ? Math.round(Math.abs(this.spin.angle) / Math.PI) * 180 : 0;
        const relSpin = wasAir ? this.spin.angle % (Math.PI * 2) : 0;
        if (spinDeg >= 180) {
          this.pendingPoints += Math.round(spinDeg * 0.9);
          this.combo += 1;
          if ((spinDeg / 180) % 2 === 1) this.stanceYaw = this.stanceYaw > 0.1 ? 0 : Math.PI;
        }
        if (wasAir && Math.abs(Math.sin(relSpin)) > 0.55) {
          this.turn.angle = Math.sign(Math.sin(relSpin)) * (Math.PI / 2);
        }
        this.spin.reset();
        this.grindDir = dot >= 0 ? 1 : -1;
        this.grinding = true;
        this.grindObs = obs;
        this.grindTime = 0;
        this.airborne = false;
        this.vy = 0;
        this.combo += 1;
        const from = (dx * axisZ - dz * axisX) * this.grindDir;
        this.grindSide = Math.abs(from) < 0.4 ? 0 : Math.sign(from);
        this.trickLabel = grindName(this.turn.angle, 0, this.grindSide * this.turn.angle > 0, false);
        this.moves.start(this.trickLabel);
        this.showCallout(spinDeg >= 180 ? `${spinDeg}° → ${this.trickLabel.toUpperCase()}` : this.trickLabel.toUpperCase());
        playSfx("click");
        return;
      }
    }
  }

  private emitSpray(count: number, spark: boolean, dirt = false): void {
    if (!spark && !dirt) {
      // Snow is soft: see-through puffs off the loaded edge, with only a few fine flakes in between
      const out = (this.carveRoll >= 0 ? -1 : 1) * (1.6 + this.speed * 0.06);
      const n = Math.max(1, Math.round(count * 0.45));
      this.powder?.burst(this.x - Math.sin(this.yaw) * 0.7, this.y + 0.1, this.z - Math.cos(this.yaw) * 0.7, this.vx * 0.42 + Math.cos(this.yaw) * out, this.vz * 0.42 - Math.sin(this.yaw) * out, n, 1.1 + Math.min(1.6, count * 0.05));
      count = Math.ceil(count * 0.6);
    }
    const backX = -Math.sin(this.yaw);
    const backZ = -Math.cos(this.yaw);
    const sideX = Math.cos(this.yaw);
    const sideZ = -Math.sin(this.yaw);
    let spawned = 0;
    for (let i = 0; i < this.sprayPool.length && spawned < count; i += 1) {
      const p = this.sprayPool[i]!;
      if (p.age < p.maxAge) continue;
      p.x = this.x + (Math.random() - 0.5) * 0.7;
      p.y = this.y + (spark ? 0.15 : 0.25);
      p.z = this.z + (Math.random() - 0.5) * 0.7;
      const sideSign = this.carveRoll >= 0 ? -1 : 1;
      p.vx = backX * (3 + Math.random() * 4) + sideX * sideSign * (2.5 + Math.random() * 3.5);
      p.vy = (spark ? 2.5 : 3.2) + Math.random() * 2.8;
      p.vz = backZ * (3 + Math.random() * 4) + sideZ * sideSign * (2.5 + Math.random() * 3.5);
      p.age = 0;
      p.maxAge = spark ? 0.35 + Math.random() * 0.22 : 0.48 + Math.random() * 0.35;
      p.scale = spark ? 0.38 : dirt ? 0.22 + Math.random() * 0.26 : 0.14 + Math.random() * 0.2;
      p.spark = spark;
      p.dirt = dirt;
      spawned += 1;
    }
  }

  private updateSpray(dt: number): void {
    if (this.camera) this.powder?.update(dt, this.camera);
    if (!this.sprayMesh) return;
    for (let i = 0; i < this.sprayPool.length; i += 1) {
      const p = this.sprayPool[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.dummy.position.set(0, -99, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 9.5 * dt;
        const life = p.age / p.maxAge;
        const sc = p.scale * (1 - life * 0.65);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.02, sc));
        this.sprayMesh.setColorAt(i, p.spark ? this.sparkColor : p.dirt ? this.dirtColor : this.snowColor);
      }
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
    if (this.sprayMesh.instanceColor) uploadUsed(this.sprayMesh.instanceColor, this.sprayMesh.count);
  }

  private updateCamera(dt: number): void {
    const camera = this.camera;
    if (!camera) return;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const sideX = Math.cos(this.yaw);
    const sideZ = -Math.sin(this.yaw);
    const cam = this.views.cam;
    const view = this.views.id;
    // A phone held upright shows little to the sides: stand further back
    const wide = 1 + Math.max(0, Math.min(0.5, (1.1 - camera.aspect) * 0.8));

    if (view === "helm" || view === "sitz") {
      // Own eyes: dragging turns the head, zooming narrows the view
      const seat = view === "sitz";
      const up = seat ? 2.3 : 2.05;
      const back = seat ? (this.lift.id === 2 ? 0.05 : 0.3) : 0.35;
      // On the chair the view follows the rise of the rope, so the summit stays in the picture
      const nod = seat ? Math.atan2(this.route!.summit.y - this.route!.valley.y, this.route!.length) * 0.75 - 0.1 : -0.1 - Math.max(-0.5, Math.min(0.7, this.slopePitch)) * 0.6;
      const dir = this.yaw - cam.yaw;
      const tilt = Math.max(-1.35, Math.min(1.2, nod + cam.lift));
      const across = seat ? this.liftSide : 0;
      camera.position.set(this.x + fwdX * back + sideX * across, this.y + up, this.z + fwdZ * back + sideZ * across);
      const flat = Math.cos(tilt);
      this.camLook.set(camera.position.x + Math.sin(dir) * flat, camera.position.y + Math.sin(tilt), camera.position.z + Math.cos(dir) * flat);
      camera.lookAt(this.camLook);
      if (seat) this.eyes.reset();
      else {
        camera.rotateZ(-eyeRoll(this.carveRoll) * 0.35);
        this.eyes.apply(camera, dt, this.camPivot.set(this.x, this.y + 1.15, this.z), this.yaw, { turn: this.airborne ? this.spin.angle : 0, flip: this.airborne ? -this.flip.angle : 0, roll: 0 });
      }
      const fov = Math.min(100, (seat ? 66 : 70 + Math.min(12, this.speed * 0.35)) * cam.zoom);
      camera.fov += (fov - camera.fov) * (this.camInit ? Math.min(1, dt * 8) : 1);
      this.camInit = true;
      camera.updateProjectionMatrix();
      return;
    }

    const rush = Math.min(1, this.speed / 28);
    const pos = this.tmpCamTarget;
    const look = this.tmpLookTarget;
    let calm = 7;
    if (this.ridingLift) {
      calm = 5;
      this.camPivot.set(this.x, this.y + 1.5, this.z);
      look.set(this.x + fwdX * 1.6, this.y + 1.5, this.z + fwdZ * 1.6);
      if (view === "vorn") {
        pos.set(this.x + fwdX * 9 + sideX * 2.6, this.y + 3.4, this.z + fwdZ * 9 + sideZ * 2.6);
        look.set(this.x - fwdX * 2, this.y + 1.6, this.z - fwdZ * 2);
      } else if (view === "hinten") pos.set(this.x - fwdX * 8.5 + sideX * 2.4, this.y + 3.2, this.z - fwdZ * 8.5 + sideZ * 2.4);
      else if (view === "oben") {
        pos.set(this.x - fwdX * 13 + sideX * 9, this.y + 24, this.z - fwdZ * 13 + sideZ * 9);
        look.set(this.x + fwdX * 5, this.y, this.z + fwdZ * 5);
      } else if (view === "hang") this.standOnSlope(pos, look);
      // Between two stations the roof of the other one would be in the picture: look from the front there
      else if (this.besideDock) pos.set(this.x + fwdX * 8.5 + sideX * 0.7, this.y + 1.7, this.z + fwdZ * 8.5 + sideZ * 0.7);
      // From the open side, so neither the rope nor the backrest is in the way
      else pos.set(this.x + fwdX * 3.4 + sideX * 7.4, this.y + 2.4, this.z + fwdZ * 3.4 + sideZ * 7.4);
      if (this.lift.id === LIFT_TRAM && view !== "hang") {
        // The big cabin needs more room: show the whole cabin and the landscape around it
        this.camPivot.set(this.x, this.y + 1.8, this.z);
        if (view === "neben") {
          pos.set(this.x - fwdX * 12 + sideX * 22, this.y + 9.5, this.z - fwdZ * 12 + sideZ * 22);
        } else {
          pos.set((pos.x - this.x) * (view === "oben" ? 1.5 : 2.7), (pos.y - this.y - 1.5) * (view === "oben" ? 1.5 : 2.7), (pos.z - this.z) * (view === "oben" ? 1.5 : 2.7)).add(this.camPivot);
        }
        look.set(this.x + fwdX * 2.5, this.y + 1.8, this.z + fwdZ * 2.5);
      }
    } else {
      // Low and close to the snow, further back the faster it gets
      const far = view === "weit" ? 1.75 : view === "oben" ? 1.5 : 1;
      const backDist = (6.8 + rush * 2.6 + (this.airborne ? 1.4 : 0)) * far;
      const camHeight = (view === "oben" ? 13 : 2.9 * far) + (this.airborne ? 0.7 : 0);
      // Swing to the outside of the turn, so the edge and the spray are visible
      const swing = view === "oben" ? 0 : this.carveRoll * 2.4;
      this.camPivot.set(this.x, this.y + 1.15, this.z);
      pos.set(this.x - fwdX * backDist + sideX * swing, this.y + camHeight, this.z - fwdZ * backDist + sideZ * swing);
      look.set(this.x + fwdX * 5.5, this.y + 1.15 - Math.max(-0.4, Math.min(0.9, this.slopePitch)) * 2.6, this.z + fwdZ * 5.5);
    }
    if (view === "hang") cam.yaw = cam.lift = 0;
    else {
      cam.apply(pos, look, this.camPivot, -Infinity);
      if (cam.yaw !== 0) look.lerp(this.camPivot, Math.min(1, Math.abs(cam.yaw)));
      const back = this.ridingLift && this.lift.id === LIFT_TRAM
        ? (camera.aspect < 1 ? 1 + Math.min(0.75, (1 - camera.aspect) * 1.35) : 1)
        : wide;
      pos.sub(this.camPivot).multiplyScalar(back).add(this.camPivot);
      // A ledge or crest behind the rider must not hide them: the camera climbs until it looks over the edge
      let over = pos.y;
      const feet = this.y + 0.35;
      for (const t of [0.15, 0.35, 0.6, 0.85]) {
        const ground = this.heightAt(this.camPivot.x + (pos.x - this.camPivot.x) * t, this.camPivot.z + (pos.z - this.camPivot.z) * t);
        over = Math.max(over, feet + (ground + 0.35 - feet) / t);
      }
      pos.y = Math.min(over, Math.max(pos.y, this.camPivot.y + 15));
    }

    const cut = !this.camInit;
    if (cut) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.camInit = true;
    } else {
      this.camPos.lerp(pos, 1 - Math.exp(-dt * calm));
      this.camLook.lerp(look, 1 - Math.exp(-dt * (calm + 3)));
    }
    this.camPos.y = Math.max(this.camPos.y, this.heightAt(this.camPos.x, this.camPos.z) + 1.5);
    this.camShake = Math.max(0, this.camShake - dt * 2.8);
    const shake = this.camShake * this.camShake * 0.3;
    camera.position.copy(this.camPos);
    camera.position.y += Math.sin(this.camShake * 34) * shake;
    camera.lookAt(this.camLook);
    this.camRoll += (-this.carveRoll * 0.16 - this.camRoll) * Math.min(1, dt * 5);
    camera.rotateZ(this.camRoll);
    const fov = view === "hang" ? Math.max(14, 34 * cam.zoom) : 60 + (this.ridingLift ? 0 : rush * rush * 16);
    camera.fov += (fov - camera.fov) * (cut ? 1 : Math.min(1, dt * 5));
    camera.updateProjectionMatrix();
  }

  /** Like somebody filming from the piste: the camera stands still, turns after the chair and moves on to the next place. */
  private standOnSlope(pos: THREE.Vector3, look: THREE.Vector3): void {
    const rope = this.rope!;
    const along = this.liftProgress * rope.length;
    const post = Math.max(0, Math.floor((along - 12) / 62));
    if (post !== this.hangPost) {
      this.hangPost = post;
      this.camInit = false;
    }
    const at = Math.min(rope.length * 0.97, post * 62 + 52);
    const ref = { x: 0, y: 0, z: 0, yaw: 0 };
    rope.place(at, ref);
    const x = ref.x + Math.cos(ref.yaw) * 16;
    const z = ref.z - Math.sin(ref.yaw) * 16;
    pos.set(x, this.heightAt(x, z) + 2.6, z);
    look.set(this.x, this.y + 1.2, this.z);
  }

  private mountHud(): void {
    this.unmountHud();
    const el = document.createElement("div");
    el.className = "snowboard-hud";
    el.innerHTML = [
      '<div class="sb-top">',
      '  <div class="sb-stats">',
      '    <span class="sb-stat"><strong data-sb-speed>0</strong> km/h</span>',
      '    <span class="sb-stat">Schnee: <strong data-sb-snow>68 cm</strong></span>',
      '    <span class="sb-stat sb-score">Style <strong data-sb-score>0</strong> <em data-sb-combo></em></span>',
      '  </div>',
      '  <div class="sb-actions">',
      '    <button type="button" class="sb-btn" data-sb-skip hidden>Gipfel direkt</button>',
      '    <button type="button" class="sb-btn" data-sb-cam title="Nächste Kamera (C)">' + rideButtonInner("camera", "Kamera") + "</button>",
      '    <button type="button" class="sb-btn" data-sb-tow title="Vom Schneemobil ziehen lassen (H)">' + rideButtonInner("tow", "Schneemobil") + "</button>",
      '    <button type="button" class="sb-btn" data-sb-mark title="Marker hierher setzen (T)">' + rideButtonInner("flag", "Marker setzen") + "</button>",
      '    <button type="button" class="sb-btn" data-sb-spot title="Zurück zum Marker (R)" hidden>' + rideButtonInner("spot", "Zum Marker") + "</button>",
      '    <button type="button" class="sb-btn" data-sb-reset aria-label="Zurück zum Gipfel">' + rideButtonInner("summit", "Gipfel") + "</button>",
      '    <button type="button" class="sb-btn sb-exit" data-sb-exit aria-label="Beenden">' + rideButtonInner("exit", "Beenden") + "</button>",
      '  </div>',
      '</div>',
      '<div class="sb-callout" data-sb-callout></div>',
      '<div class="sb-balance" data-sb-balance hidden><span>Gleichgewicht</span><i><b data-sb-balance-dot></b></i><small>Linker Stick oder A/D</small></div>',
      '<div class="sb-lift" data-sb-lift hidden>',
      '  <p class="sb-lift-way"><span>Tal</span><i><b data-sb-fill></b></i><span data-sb-left></span></p>',
      '  <div class="sb-lift-views" role="group" aria-label="Kamera im Lift">' + this.liftViews.all.map((v) => '<button type="button" data-view="' + v.id + '">' + v.name + "</button>").join("") + "</div>",
      '  <small>Ziehen dreht die Kamera, Mausrad oder zwei Finger holen heran</small>',
      '</div>',
      '<button type="button" class="sb-again" data-sb-again hidden>Mit dem Lift hoch <kbd>L</kbd></button>',
      '<button type="button" class="sb-again" data-sb-mid hidden>An Zwischenstation aussteigen <kbd>L</kbd></button>',
      '<div class="sb-transfer" data-sb-transfer hidden></div>',
      '<button type="button" class="sb-again" data-sb-towpill hidden><span></span> <kbd>H</kbd></button>',
      `<div class="sb-goals" data-sb-goals hidden><b>Wohin?</b>${TOW_GOALS.map(([goal, text], i) => `<button type="button" data-goal="${goal}" aria-pressed="false">${text} <kbd>${i + 1}</kbd></button>`).join("")}</div>`,
      '<div class="sb-nosnow" data-sb-nosnow hidden><i></i><span data-sb-nosnow-text></span><button type="button" data-sb-off>Absteigen <kbd>F</kbd></button></div>',
      '<div class="sk-pads">',
      '  <div class="sk-stick" data-sb-left-stick aria-label="Lenken, Schuss und Bremse"><i></i><span class="t">Vor</span><span class="b">Zurück</span></div>',
      '  <div class="sk-right">',
      '    <div class="sk-holds"><button type="button" class="sk-hold" data-sb-grab>Grab</button></div>',
      '    <div class="sk-stick sk-tricks" data-sb-right-stick aria-label="Das Brett: runter und hoch schnippen für Ollie, zur Seite querstellen"><i></i><span class="t">Ollie</span><span class="l">Quer</span><span class="r">Quer</span><span class="b">Knie</span></div>',
      '  </div>',
      '</div>',
      '<div class="sk-keys"><span><kbd>W A S D</kbd> fahren</span><span><kbd>Leertaste</kbd> halten, loslassen: Ollie</span><span><kbd>N</kbd> Nollie</span><span>in der Luft:</span><span><kbd>A D</kbd> Spin</span><span><kbd>W S</kbd> Salto</span><span><kbd>J L</kbd> quer</span><span><kbd>E</kbd> Grab</span></div>',
    ].join("");
    document.body.appendChild(el);
    this.hudEl = el;
    this.speedValEl = el.querySelector("[data-sb-speed]");
    this.snowValEl = el.querySelector("[data-sb-snow]");
    this.scoreValEl = el.querySelector("[data-sb-score]");
    this.comboValEl = el.querySelector("[data-sb-combo]");
    this.calloutEl = el.querySelector("[data-sb-callout]");
    this.camBtnEl = el.querySelector("[data-sb-cam]");
    this.skipLiftBtnEl = el.querySelector("[data-sb-skip]");
    this.liftBarEl = el.querySelector("[data-sb-lift]");
    this.liftFillEl = el.querySelector("[data-sb-fill]");
    this.liftLeftEl = el.querySelector("[data-sb-left]");
    this.dragMeterEl = el.querySelector("[data-sb-balance]");
    this.againEl = el.querySelector("[data-sb-again]");
    this.midExitEl = el.querySelector("[data-sb-mid]");
    this.transferEl = el.querySelector("[data-sb-transfer]");
    this.transferShown = "";
    this.midExitEl?.addEventListener("click", () => this.exitAtMidStation());
    this.againEl?.addEventListener("click", () => this.takeLift());
    this.towBtnEl = el.querySelector("[data-sb-tow]");
    this.towPillEl = el.querySelector("[data-sb-towpill]");
    this.towGoalEl = el.querySelector("[data-sb-goals]");
    this.towShown = "";
    this.towAsk = false;
    for (const button of this.towGoalEl!.querySelectorAll<HTMLElement>("[data-goal]")) button.addEventListener("click", () => this.pickTowGoal(button.dataset.goal as TowGoal));
    this.towText = "";
    for (const button of [this.towBtnEl, this.towPillEl]) button?.addEventListener("click", () => this.toggleTow());
    this.liftBarEl?.querySelectorAll<HTMLElement>("[data-view]").forEach((btn) => btn.addEventListener("click", () => this.pickView(btn.dataset.view!)));

    this.skipLiftBtnEl?.addEventListener("click", () => this.skipLift());
    this.noSnowEl = el.querySelector("[data-sb-nosnow]");
    this.noSnowTextEl = el.querySelector("[data-sb-nosnow-text]");
    this.offBtnEl = el.querySelector("[data-sb-off]");
    this.offBtnEl?.addEventListener("click", () => this.dismount());
    this.camBtnEl?.addEventListener("click", () => this.toggleCamera());
    this.resetBtnEl = el.querySelector("[data-sb-reset]");
    el.querySelector("[data-sb-mark]")?.addEventListener("click", () => this.mark());
    el.querySelector("[data-sb-spot]")?.addEventListener("click", () => this.toStart());
    this.resetBtnEl?.addEventListener("click", () => this.resetToSummit());
    el.querySelector("[data-sb-exit]")?.addEventListener("click", () => this.stop(true));
    const hold = (selector: string, press: (held: boolean) => void): void => {
      const btn = el.querySelector(selector) as HTMLElement | null;
      if (!btn) return;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add("held", "on");
        press(true);
      });
      const up = (): void => {
        if (!btn.classList.contains("held")) return;
        btn.classList.remove("held", "on");
        press(false);
      };
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(type, up);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    };
    hold("[data-sb-grab]", (held) => this.setGrabHeld(held));

    this.left = new PadStick(el.querySelector<HTMLElement>("[data-sb-left-stick]")!, () => {
      const { x, y } = this.left ?? { x: 0, y: 0 };
      this.stickSteer = -x; // left = +1, right = -1
      this.stickThrottle = y; // up = +1 (Schuss), down = -1 (Bremse)
    });
    this.right = new PadStick(el.querySelector<HTMLElement>("[data-sb-right-stick]")!, () => this.trickStick(this.right?.x ?? 0, this.right?.y ?? 0));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Right stick, only the board: down and up = ollie, up and down = nollie, to a side = across. */
  private trickStick(x: number, y: number): void {
    if (x === 0 && y === 0) {
      this.board.reset();
      return;
    }
    const move = this.board.move(x, y, performance.now() / 1000);
    if (!move || this.busy) return;
    const pop = move.power;
    if (this.grinding) this.triggerJump(pop, move.nollie);
    else if (this.airborne) {
      // A moment late on the lip still counts
      if (this.airTime > 0.2 || this.popped) return;
      this.popped = true;
      this.vy += 1.4 + pop * 2.8;
      if (pop > 0.9) this.showCallout("PERFEKTER ABSPRUNG!");
    } else this.triggerJump(pop, move.nollie);
  }

  /**
   * In the air the rider leans into the turns: left stick (or A and D) to a side = spin, back (S) = backflip,
   * forward (W) = frontflip. Whatever was pressed for the ride before the jump has to come back to the middle first,
   * for each direction on its own.
   */
  private stickInAir(): void {
    if (!this.airborne || this.busy) {
      this.stickFree = this.leanFree = false;
      this.stickSpins(false);
      this.stickFlips(0);
      return;
    }
    const steer = this.scriptSteer === null ? this.steerInput() : 0;
    const side = Math.abs(steer);
    const ride = this.rideStick();
    if (side < 0.35) this.stickFree = true;
    if (Math.abs(ride) < 0.35) this.leanFree = true;
    const lean = this.leanFree ? ride : 0;
    if (this.stickSpin && side < 0.35) this.stickSpins(false);
    else if (!this.stickSpin && this.stickFree && side > 0.55 && side > Math.abs(ride) * 0.8) this.stickSpins(true, steer);
    if (this.stickFlip && Math.abs(lean) < 0.35) this.stickFlips(0);
    else if (!this.stickFlip && Math.abs(lean) > 0.55 && Math.abs(lean) > side * 0.8) this.stickFlips(lean < 0 ? 1 : -1);
  }

  /** Forward and back of the riding stick or keys. */
  private rideStick(): number {
    if (this.scriptThrottle !== null) return 0;
    const keys = (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    return keys || this.stickThrottle;
  }

  private stickSpins(on: boolean, dir = 0): void {
    if (this.stickSpin === on) return;
    this.stickSpin = on;
    if (on) this.startSpin(null, dir);
    else this.spin.release();
  }

  /** 1 = leaning back, -1 = forward, 0 = upright again. */
  private stickFlips(dir: 1 | -1 | 0): void {
    if (this.stickFlip === (dir !== 0)) return;
    this.stickFlip = dir !== 0;
    if (dir !== 0) this.startFlip(false, dir);
    else this.flip.release();
  }

  /** Game controller, same layout as the two sticks on the phone. */
  private readPad(): void {
    const p = (navigator.getGamepads?.() ?? []).find((g) => g?.connected && g.axes.length >= 4);
    if (!p) return;
    const dead = (v: number): number => (Math.abs(v) > 0.15 ? v : 0);
    this.stickSteer = -dead(p.axes[0]!);
    this.stickThrottle = -dead(p.axes[1]!);
    this.trickStick(dead(p.axes[2]!), -dead(p.axes[3]!));
    const on = (i: number): boolean => Boolean(p.buttons[i]?.pressed);
    const now = (on(0) ? 1 : 0) | (on(9) ? 2 : 0) | (on(8) ? 4 : 0) | (on(1) ? 8 : 0) | (on(7) || on(6) || on(2) ? 16 : 0) | (on(3) ? 32 : 0) | (on(12) ? 64 : 0) | (on(13) ? 2 : 0);
    const changed = now ^ this.padWas;
    const fresh = now & changed;
    this.padWas = now;
    if (changed & 1) this.setJumpHeld((now & 1) !== 0);
    if (changed & 16) this.setGrabHeld((now & 16) !== 0);
    if (fresh & 2) this.toStart();
    if (fresh & 64) this.mark();
    if (fresh & 4) this.toggleCamera();
    if (fresh & 8) this.dismount();
    if (fresh & 32 && this.canTakeLift) this.takeLift();
  }

  private updateHud(): void {
    if (this.speedValEl) this.speedValEl.textContent = String(Math.round(this.speed * 3.2));
    if (this.snowValEl) {
      const m = this.snowDepthCm / 100;
      this.snowValEl.textContent = m < 0.03 ? "0 cm · kein Schnee!" : formatSnowDepth(m);
      this.snowValEl.style.color = m < 0.03 ? "#ff8a7a" : m < 0.15 ? "#f5c451" : "";
    }
    if (this.ridingLift && this.route && this.liftFillEl && this.liftLeftEl) {
      const k = Math.max(0, Math.min(1, this.liftProgress));
      this.liftFillEl.style.width = Math.round(k * 100) + "%";
      const left = "Gipfel in " + Math.max(1, Math.round((1 - k) * this.route.length)) + " m" + (this.liftMates.length > 0 ? " · mit " + this.liftMates.map((mate) => mate.name).join(", ") : "");
      if (this.liftLeftEl.textContent !== left) this.liftLeftEl.textContent = left;
    }
    this.showTowGoals();
    if ((this.towScan += 1) % 12 === 0 || this.tow.on !== (this.towText === "Seil loslassen")) {
      const mate = this.ridingLift || this.crashTimer > 0 ? null : this.tow.friend(this.x, this.z);
      const text = this.tow.on ? "Seil loslassen" : mate ? "Von " + mate.name + " ziehen lassen" : "";
      if (text !== this.towText && this.towPillEl) {
        this.towText = text;
        this.towPillEl.hidden = !text;
        this.towPillEl.firstElementChild!.textContent = text;
      }
      if (this.towBtnEl) this.towBtnEl.hidden = this.ridingLift || this.tow.on || mate !== null;
      setRideButton(this.towBtnEl, this.tow.called ? "Kommt gleich" : "Schneemobil");
    }
    if (this.againEl) this.againEl.hidden = !this.canTakeLift || this.towText !== "" || this.towAsk;
    if (this.midExitEl) this.midExitEl.hidden = this.midExit() === null;
    this.showTransfers();
    if (this.noSnowEl) {
      const low = !this.ridingLift && !this.airborne && !this.grinding && this.sinkTimer <= 0 && this.crashTimer <= 0 && this.snowDepthCm < 15;
      const off = this.canDismount;
      this.noSnowEl.hidden = (!low && !off) || this.tow.on || this.towGoals;
      this.noSnowEl.dataset.level = !low ? "ok" : this.snowDepthCm < 3 ? "none" : "thin";
      const text = !low ? "Du stehst" : this.snowDepthCm < 3 ? "Kein Schnee" : "Wenig Schnee";
      if (this.noSnowTextEl && this.noSnowTextEl.textContent !== text) this.noSnowTextEl.textContent = text;
      if (this.offBtnEl) this.offBtnEl.hidden = !off;
    }
    if (this.scoreValEl) this.scoreValEl.textContent = String(Math.round(this.score));
    if (this.comboValEl) this.comboValEl.textContent = this.combo > 1 ? "×" + this.combo : "";
  }

  private unmountHud(): void {
    this.marker.rest();
    this.pose = null;
    sportGoals.end();
    if (this.hudEl) {
      this.hudEl.remove();
      this.hudEl = null;
      this.left = this.right = null;
    }
  }

  stop(notify: boolean): void {
    if (!this.active) return;
    this.active = false;
    playerSeat.cell = -1;
    this.views.detach();
    this.letGo();
    document.body.classList.remove("lift-ride");
    this.ridingLift = false;
    this.grinding = false;
    this.grindObs = null;
    this.grindBoard = null;
    this.keys.clear();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("snowboard-active");
    this.unmountHud();
    updateSnowboardAudio(null);

    // Notify room that we stopped snowboarding
    if (this.opts.onPose) {
      this.opts.onPose({
        playerId: this.opts.playerId ?? "",
        name: this.opts.playerName ?? "Spieler",
        x: this.x,
        y: this.y,
        z: this.z,
        yaw: this.yaw,
        pitch: 0,
        roll: 0,
        speed: 0,
        trick: "",
        grinding: false,
        airborne: false,
        lookSeed: this.lookSeed,
        active: false,
      });
    }

    if (this.scene) {
      this.scene.remove(this.root);
      this.dropJumps();
      if (this.track) {
        this.scene.remove(this.track.mesh);
        this.track.dispose();
        this.track = null;
      }
      if (this.track2) {
        this.scene.remove(this.track2.mesh);
        this.track2.dispose();
        this.track2 = null;
      }
      this.jumps = [];
      if (this.sprayMesh) {
        this.scene.remove(this.sprayMesh);
        this.sprayMesh.geometry.dispose();
        (this.sprayMesh.material as THREE.Material).dispose();
        this.sprayMesh.dispose();
        this.sprayMesh = null;
      }
    }
    this.powder?.dispose();
    this.powder = null;
    this.rider = null;
    this.spin.reset();
    this.tow.end();
    disposeObject3D(this.root);
    this.root.clear();
    this.riderGroup = null;

    if (this.camera) {
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
    }

    if (notify) this.opts.onStop?.();
  }
}
