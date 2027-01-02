import { cellsAtChangedStrips, type PisteStrip } from "./pisteStrips.ts";
import { seasonCaps, seasonCompile, setSeasonLook } from "./seasonLook.ts";
import { SeasonDecor } from "./seasonDecor.ts";
import { AvenueLayer } from "./avenueLayer.ts";
import { DirtPathLayer } from "./dirtPathLayer.ts";
import { ParkingGates } from "./parkingGates.ts";
import { GardenLayer } from "./gardenLayer.ts";
import { FenceLayer } from "./fenceLayer.ts";
import { SeasonFall } from "./seasonFall.ts";
import { StormFxLayer } from "./stormFxLayer.ts";
import { tornadoCarPose, type DamagedBuilding, type LightningStrike, type StormRepairWorker, type StormSnapshot } from "../../../shared/src/index.ts";
import { FairyLights } from "./fairyLights.ts";
import { NeonSigns } from "./neonSigns.ts";
import { auroraOn } from "./northernLights.ts";
import { snowyBiome } from "../../../shared/src/season.ts";
import type { SolidMesh } from "../walk/citySolids.ts";
import { WallTags } from "./wallTags.ts";
import { CoastDecor, WASH_GLSL } from "./coastDecor.ts";
import { paintCurrents } from "./currents.ts";
import { buildBoatGeometry, type BoatKind } from "./boatModels.ts";
import { GreeneryMemory } from "./greeneryMemory.ts";
import { growInstances } from "./instanceGrow.ts";
import { BOAT_SEA_Y, boatAt, laneClear, planHarbor, routeOnWater, type BoatPose, type BoatRoute, type HarborBoat } from "./harborTraffic.ts";
import { AdaptiveResolution } from "./adaptiveResolution.ts";
import { RangeArea } from "./rangeArea.ts";
import { baseKey, madeWhenSeen, solarMount } from "./buildingVariants.ts";
import { TerrainBrushPreview, TerrainChunkManager, type CachedBaseGrid } from "./terrainChunks.ts";
import { WaterPeopleLayer } from "./waterPeople.ts";
import { RouteLayer } from "./routeLayer.ts";
import { FunparkLayer, funparkTurn } from "./funparkLayer.ts";
import { RunEditLayer } from "./runEditLayer.ts";
import { SkateparkLayer } from "./skateparkLayer.ts";
import { PierLayer } from "./pierLayer.ts";
import { SkiResortLayer } from "./skiResortLayer.ts";
import { LookFade } from "./lookFade.ts";
import { PeerFigures } from "./peerFigures.ts";
import { SeaAnimals } from "./seaAnimals.ts";
import { avatarKey, defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { FarIsles } from "./farIsles.ts";
import { SurfWavesLayer } from "./surfWaves.ts";
import { SurfForecast } from "./surfForecast.ts";
import { JetskiLayer, type JetskiSpot } from "./jetskiLayer.ts";
import type { TerrainBrushMode } from "../../../shared/src/index.ts";
import * as THREE from "three";
import { personPoseKey as personKey } from "./personKey.ts";
import { CityFountains } from "./cityFountains.ts";
import { CityParking, type ParkingNews } from "./cityParking.ts";
import { buildParkingModel, modelForParking } from "./parkingModel.ts";
import { setCalendar, viewClimate, viewSeason, viewSeasonMix, withSky } from "../game/devPrefs.ts";
import type { SkyKind } from "../../../shared/src/climate.ts";
import {
  CELL_SIZE,
  DIRS,
  GRID_SIZE,
  POWER_BIT,
  ServiceKind,
  WATER_BIT,
  Zone,
  findSurfSpots,
  cellCoords,
  cellHeight,
  cellToWorld,
  cityBuildingRot,
  cityRotYaw,
  parkingRot,
  inBounds,
  cellIndex,
  cityNoticeSpot,
  computeTraffic,
  helpBadges,
  powerOutageBadges,
  utilityOutageBadges,
  waterOutageBadges,
  festCells,
  isDeco,
  isOwnHome,
  isBeach,
  isBridge,
  isLine,
  isPipe,
  isRoad,
  isAvenue,
  isDirt,
  avenueLantern,
  isPlaza,
  roadLamp,
  populationOf,
  lifeActivity,
  hasRusticBridgeAt,
  hasShorePierAt,
  shorePierOverWater,
  isPlant,
  isWater,
  occupancyStamp,
  cellsWith,
  filledCells,
  layerHash,
  withStillTerrain,
  oceanMask,
  cellFlattened,
  funparkPose,
  type FunparkTune,
  isFunparkService,
  skateSite,
  type SkateExt, type SkatePiece,
  airfieldLevel,
  seaworldLevel,
  padHeight,
  isBigAirport,
  isBigTierpark,
  tierparkRoadSide,
  vegetationRoll,
  natureCluster,
  terrainNoise,
  vertexHeight,
  cityGroundY,
  streetCells,
  streetTop,
  scatterHash as scatter,
  vertexSand,
  waterDir,
  HARBOR_SEA_PUSH,
  cellBudget,
  isSupplyBoosted,
  houseUpgradesAt,
  constructionJobPhase,
  houseJobsAt,
  moodBonus,
  serviceInfo,
  serviceNearby,
  sampleLiveTerrainHeight,
  SNOW_CANNON_RADIUS_WORLD,
  computeSkiRunRoute,
  liftLineSegments,
  liftRuns,
  isSkiService,
  activeSnowCannonSprays,
  activeSnowCannonSignature,
  citySnowDepth,
  localSnowDepthAt,
  genKey,
  snowLineOf,
  chunkGridSize,
  copyStaticLayers,
  dirtyViewChunks,
  cellInDirtyChunks,
  changedEntries,
  reshapedCells,
  clearedCells,
  isCellCleared,
  viewChunkCells,
  type CityState,
  type SeaAnimalKind,
  type Climate,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { FestLayer } from "./festLayer.ts";
import { StormLayer } from "./stormLayer.ts";
import { CityGreens, buildGreenModels, greenKey } from "./cityGreens.ts";
import { StreetCrowd, bikeGeometry, cafeGeometry } from "./streetCrowd.ts";
import { beachVisitors, carsById, streetCars, streetPedestrians, tradeTourists, type PedPurpose, type BeachVisitor, type StreetCar, type StreetPedestrian, type TradeTourist } from "../../../shared/src/people.ts";
import { StyleFx } from "./styleFx.ts";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GlowMap, glowCompile, neonAt, QUARTER_TINTS } from "./nightGlow.ts";
import { finishInstances, uploadUsed } from "./instanceUpload.ts";
const STORM_GROUND_FOG = new THREE.Color(0x4a4852);
import { applyLook, COLOR_GRADE, createAtmosphere, goldenAmount, layoutClouds, nightAmount, nightWindowCompile, poseSun, seaMaterial, type Atmosphere } from "./look.ts";
import { guardBloom } from "./pixelGuard.ts";
import { CLEAR, CORNER_SPEED, driveSpeed, HALT, heading, laneLength, waysMeet } from "./carDrive.ts";
import { TrafficLines, type LineRoads } from "./trafficLines.ts";
import { lanePose, TURN } from "./carLane.ts";
import {
  BAG_COLORS, CURB, DOG_COLORS, DOOR_DEPTH, UMBRELLA_COLORS, besideLead, dogGeometry, handUmbrellaGeometry, shoppingBagGeometry, sideOf, talkTexture, wayFromDoor, wayToDoor, type Vec,
} from "./pedLife.ts";
import { AmbientLayer, crowdScale, planAmbient, type AmbientBalloonInfo } from "./ambient.ts";
import { CityBackyardLifeLayer, type BackyardSpot } from "./cityBackyardLife.ts";
import { FarmWorkerLayer, type FarmSpot } from "./farmWorkerLayer.ts";
import { CityIncidentLayer, type AccidentTriggerResult } from "./cityIncidentLayer.ts";
import type { PoliceIncidentStatus, WildAnimalState } from "../../../shared/src/index.ts";
import { LumberLayer } from "./lumberLayer.ts";
import { GoodsPops } from "./goodsPops.ts";
import { HireFlight } from "./hireFlight.ts";
import { TruckLayer } from "./truckLayer.ts";
import { ConstructionVanLayer } from "./constructionVanLayer.ts";
import { PowerLayer } from "./powerLayer.ts";
import { WIND_GLSL, WindField } from "./windField.ts";
import { waterWind } from "./waterCraft.ts";
import { fleetKeyFor, fleetModels, loadFleet, wheelSpinMaterial } from "./cityFleet.ts";
import { civilianLook, civilianVariantFor, seedForName, type CrowdLook } from "./characterModels.ts";
import { UPGRADE_SPOTS, computeSitePlacement, computeSiteWorkers, gardenPlan, homeShift, type GardenItem } from "./constructionLayout.ts";
import { WildlifeLayer } from "./wildlifeLayer.ts";
import { HuntingLayer } from "./huntingLayer.ts";
import { ShotEffect } from "./shotEffect.ts";
import { BuildingAnimLayer } from "./buildingAnimLayer.ts";
import { BuildFxLayer } from "./buildFxLayer.ts";
import { BuildSites, SITE_MS, SITES_MAX, siteFloor, siteHeight, type Site } from "./buildSite.ts";
import type { LogisticsTruck } from "../../../shared/src/index.ts";
import { MonorailLayer, type PassengerView } from "./monorailLayer.ts";
import { NatureLod } from "./natureLod.ts";
import { FarShapes } from "./farShapes.ts";
import { gfxProfile, loadGfxPreset, type GfxPreset, type GfxProfile } from "./quality.ts";
import {
  compose,
  buildHydrantGeometry,
  buildLitterBinGeometry,
  buildBusShelterGeometry,
  buildCarModels,
  buildCraneGeometry,
  buildWheelRimGeometry,
  buildArmLampGeometry,
  buildOldLampGeometry,
  buildStreetLampPoleGeometry,
  buildBeachGrassGeometry,
  buildBeachParasolGeometry,
  buildBusStopSignGeometry,
  buildPostboxGeometry,
  buildStreetPlanterGeometry,
  buildHomeLotGeometry,
  buildYardHedgeGeometry,
  buildYardFenceGeometry,
  buildYardFlowerbedGeometry,
  buildBackyardPatioGeometry,
  buildBackyardUmbrellaTableGeometry,
  buildBackyardRaisedBedGeometry,
  buildBackyardTreeGeometry,
  buildBackyardShedGeometry,
  buildBackyardGrillBenchGeometry,
  buildUpgradePoolGeometry,
  buildUpgradeSolarGeometry,
  buildUpgradePavilionGeometry,
  buildUpgradeGarageGeometry,
  buildUpgradeGreenhouseGeometry,
  buildUpgradeSitePhase1Geometry,
  buildUpgradeSitePhase2Geometry,
  buildUpgradeSitePhase3Geometry,
  buildShoreReedGeometry,
  buildWaterLilyGeometry,
  buildShorePierGeometry,
  buildRusticWoodBridgeGeometry,
  buildWildBushGeometry,
  buildWildFlowerGeometry,
  buildFernGeometry,
  buildBeachPilingGeometry,
  buildBeachStoneGeometry,
  buildGrassTuftGeometry,
  buildModels,
  buildPersonModels,
  buildPlaneGeometry,
  buildTowelGeometry,
  buildUmbrellaGeometry,
  buildWakeGeometry,
  buildRockModels,
  buildTreeModels,
  modelForFarm,
  modelForLumber,
  modelForMine,
  modelForService,
  buildLookedModel,
  inLook,
  modelForBuilding,
  modelForZone,
  type PersonPose,
} from "./models.ts";
import { buildTourismModel, modelForTourism } from "./tourismModel.ts";
import { noticeBoardGeometry } from "./parkModels.ts";
import {
  externalPeopleAnimated,
  externalPeopleReady,
  externalPersonGeometry,
  externalPersonPoseKeys,
  loadExternalModels,
  personFrameKey,
  personIdleKey,
  walkCycleDistance,
  PERSON_VARIANT_COUNT,
} from "./externalModels.ts";
import {
  chooseRoadTile,
  externalRoadTile,
  externalRoadTilesReady,
  loadRoadTiles,
  KENNEY_BRIDGE_DECK_SPLIT,
  KENNEY_BRIDGE_DECK_SURFACE,
  KENNEY_PILLAR_HEIGHT,
  KENNEY_ROAD_SURFACE,
  roadCellCorners,
  pavementAt,
  roadSurfaceAt,
  roadTileDeform,
  type RoadTileKind,
  PLAZA_KINDS,
  choosePlaza,
  openQuarters,
} from "./roadTiles.ts";

const CORNER_ROT: Record<number, number> = {
  3: 0,
  9: Math.PI / 2,
  12: Math.PI,
  6: -Math.PI / 2,
};

const CAP = GRID_SIZE * GRID_SIZE;
/** So far a car looks ahead. */
const CAR_SIGHT = 15;
/** Lazily filled cell-centre cache for point(). */
const CELL_POINTS: Array<{ x: number; z: number } | undefined> = [];

const PED_GAP = 1.15;

/**
 * 0.138: uniform grid buckets for "who is near me" checks (cars and pedestrians keeping their distance).
 * Before, every car tested every other car and every walker every other walker each frame (O(n²)).
 * Cells are larger than the gap plus one frame of travel, so the 3×3 neighbourhood finds the same neighbours.
 */
class NearBuckets<T extends { x: number; z: number }> {
  private readonly cells = new Map<number, T[]>();
  private readonly spare: T[][] = [];
  private readonly found: T[] = [];
  private size = 1;

  fill(items: readonly T[], size: number): void {
    this.size = size;
    for (const list of this.cells.values()) {
      list.length = 0;
      this.spare.push(list);
    }
    this.cells.clear();
    for (const item of items) {
      const key = this.key(Math.floor(item.x / size), Math.floor(item.z / size));
      let list = this.cells.get(key);
      if (!list) {
        list = this.spare.pop() ?? [];
        this.cells.set(key, list);
      }
      list.push(item);
    }
  }

  /** Items in the 3×3 cells around (x, z); the returned array is reused by the next call. */
  near(x: number, z: number): readonly T[] {
    const out = this.found;
    out.length = 0;
    const cx = Math.floor(x / this.size);
    const cz = Math.floor(z / this.size);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const list = this.cells.get(this.key(cx + dx, cz + dz));
        if (list) for (const item of list) out.push(item);
      }
    }
    return out;
  }

  private key(ix: number, iz: number): number {
    return (ix + 32768) * 65536 + (iz + 32768);
  }
}

interface Walker {
  id: string;
  home: number;
  surname: string;
  driver: string;
  members: string;
  label: string;
  kind: string;
  model?: string;
  from: number;
  to: number;
  t: number;
  speed: number;
  color: number;
  x: number;
  z: number;
  /** 0.141.1: remaining road cells to the destination (goal). */
  route?: number[];
  goal?: number;
  /** Seconds without progress (stuck detector). */
  stuck?: number;
  px?: number;
  pz?: number;
  trip?: number;
  /** Cell before `from` and the one after `to` (known shortly before the junction): both shape the corner. */
  prev?: number;
  next?: number;
  yaw?: number;
  /** Units per second right now. */
  going?: number;
  /** … and the speed it would like to drive. */
  wish?: number;
  /** Junction cell the car has entered (or is still leaving). */
  inside?: number;
  /** Half its length. */
  half?: number;
  /** Smoothed on-screen pose. */
  vx?: number;
  vz?: number;
  vyaw?: number;
  /** Height drawn last: behind a ramp the car comes down in a small hop. */
  vy?: number;
  /** 0.209.1: dropped from the street roster; drives home instead of popping away mid-road. */
  leaving?: boolean;
  /** Wheel spin angle in radians, advanced by travelled distance. */
  wheelSpin?: number;
  wheelX?: number;
  wheelZ?: number;
}

interface Pedestrian {
  id: string;
  home: number;
  name: string;
  child: boolean;
  /** Decides body and clothes, goes with the name. */
  look: number;
  from: number;
  to: number;
  t: number;
  speed: number;
  color: number;
  side: number;
  x: number;
  z: number;
  happy: boolean;
  activityLabel?: string;
  /** Cells walked in total (never resets at corners), drives the walk cycle. */
  walked: number;
  /** 0.137: seconds left of a short stop (shop window, park, chat). */
  wait?: number;
  /** Where the stop looks at. */
  waitYaw?: number;
  /** Smoothed on-screen pose (no heading snaps at eye height). */
  vx?: number;
  vz?: number;
  vh?: number;
  /** 0.141.1: remaining road cells to the destination (goal). */
  route?: number[];
  /** 0.163: no longer in the roster — walks home and only disappears at the doorstep. */
  leaving?: boolean;
  leaveAt?: number;
  goal?: number;
  stuck?: number;
  px?: number;
  pz?: number;
  trip?: number;
  /** 0.161: continuous sidewalk/crosswalk waypoints (world space) so turns never jump or shove. */
  waypoints?: Array<{ x: number; z: number; cross?: boolean }>;
  /** Why they are out; picks shops, parks, the workplace … as destinations. */
  purpose?: PedPurpose;
  workplace?: number;
  /** Family member they walk with (id) and their place in that group (1–3). */
  with?: string;
  place?: number;
  /** Building or park the current trip leads to. */
  target?: number;
  /** Going in, being inside/lingering, or coming back out of `target`. */
  visit?: { stage: "in" | "stay" | "out"; cell: number; road: number; door: Vec; shift: number; secs: number; hidden: boolean };
  /** At home and off the street: drop on the next sync. */
  gone?: boolean;
  /** Seconds of small talk left, and until the next one is allowed. */
  chat?: number;
  chatRest?: number;
  /** Springt gerade zur Seite: Restzeit und Richtung. */
  leap?: number;
  leapX?: number;
  leapZ?: number;
  /** Schaut dem Spieler nach: grüßt oder schimpft. */
  mood?: "greet" | "scold";
  /** Uhrzeit (flightTime), ab der wieder gegrüßt bzw. gesprungen wird. */
  greetAt?: number;
  leapAt?: number;
  /** Who of the two talks first (0/1). */
  chatTurn?: number;
  runner?: boolean;
  dog?: number;
  bag?: number;
  umbrella?: number;
  /** Seconds waited at the kerb; on the road right now (cars stop). */
  kerb?: number;
  /** Seconds of ignoring the crowd after being hemmed in. */
  squeeze?: number;
  crossing?: boolean;
  /** Accident they already stopped to look at. */
  gawked?: number;
  /** Shop or park beside `interestAt` (looked up once per cell). */
  interest?: number | null;
  interestAt?: number;
  /** Smoothed speed factor 0..1 (soft acceleration & braking ramp). */
  pace?: number;
  /** Individual natural pace variation (0.88..1.14). */
  paceVar?: number;
  /** Actual world distance walked (drives walk cycle with zero foot-sliding). */
  walkDist?: number;
  /** Previous cell for continuous corner/crosswalk routing. */
  prevFrom?: number;
  /** Actual movement heading (tracks true velocity vector). */
  moveYaw?: number;
}

interface Overlays {
  zones: boolean;
  power: boolean;
  water: boolean;
  mood?: boolean;
  services?: boolean;
  logistics?: boolean;
  contour?: boolean;
  wind?: boolean;
  traffic?: boolean;
}

interface Flight {
  cell: number;
  phase: number;
  parked?: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

const BIKE_COLORS = [0xd8432f, 0x2f8f86, 0xf0b83a, 0x7a4a7c, 0x4f86a8, 0xf3e6cc];

type StaticCellOp =
  | { t: "put"; mesh: THREE.InstancedMesh; slot?: number; x: number; y: number; z: number; sx: number; sy: number; sz: number; rotY: number; color: number }
  | { t: "euler"; mesh: THREE.InstancedMesh; slot?: number; x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number; color: number }
  | {
      t: "road";
      slot?: number;
      choice: { kind: RoadTileKind; quarterTurns: number };
      x: number;
      bottomY: number;
      z: number;
      deform: { corners: readonly [number, number, number, number]; flippedDiagonal: boolean } | null;
    }
  | { t: "model"; slot?: number; key: string; x: number; z: number; color: number; cell: number; y: number; rotY: number };

type StaticCellExtra = {
  farm: FarmSpot[];
  yard: BackyardSpot[];
  wheel: number[];
};

export class CityRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly dummy = new THREE.Object3D();
  private readonly wireDir = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private readonly sun: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private readonly atmosphere: Atmosphere;
  private quality: GfxProfile;
  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  /** Graphics style (Standard / Pixel-Art / Comic). */
  private fx!: StyleFx;
  private bloom: UnrealBloomPass | null = null;
  private renderPass: RenderPass | null = null;
  private readonly windowNight = { value: 0 };
  private windowLight = 0;
  private readonly terrainDetail = { value: 1 };
  /** 0.138.1: one soft light map for the whole city at night (lamps, windows, hubs). */
  private readonly glow = new GlowMap();
  private glowSig = 0;
  private weatherOverride: SkyKind | null = null;
  /** Thunderstorm or fog right now. */
  skyExtra: Climate["extra"] = null;
  readonly storm = new StormLayer();
  readonly fests = new FestLayer();
  private dayExposure = 1;
  /** Squares kept free of trees for a feast. */
  private clearing = new Set<number>();
  private frameIndex = 0;
  lastFrameMs = 16;
  private readonly resolution = new AdaptiveResolution();
  private lastRenderAt = 0;
  /** Test pictures always use the full resolution. */
  private readonly fixedResolution = /[?&](e2e|preview)\b/.test(location.search);
  /** Perf probes (rolling, exposed via window.__cityline). */
  lastSyncMs = 0;
  /** Cells whose static models were rebuilt this sync (rest replayed from cache). */
  lastPaintedCells = 0;
  lastDirtyChunks = 0;
  private staticLayers: Uint8Array[] | null = null;
  private staticCellOps: StaticCellOp[][] = [];
  private staticCellExtra: StaticCellExtra[] = [];
  private paintCell = -1;
  private innerStaticPut = false;
  private replayingStatic = false;
  private skipStatic = new Uint8Array(0);
  private staticPaintMode = "";
  /** In-place chunk paint: keep other instances on the GPU, only rewrite dirty cells. */
  private staticPartial = false;
  private staticHaveSlots = false;
  private oldStaticOps: StaticCellOp[] | undefined;
  private oldOpUsed = new Uint8Array(0);
  private staticTouched = new Set<THREE.InstancedMesh>();
  private lastPutSlot = 0;
  private farmMark = 0;
  private yardMark = 0;
  private wheelMark = 0;
  lastUpdateMs = 0;
  drawCalls = 0;
  triangles = 0;
  private readonly shadowCasters: THREE.Object3D[] = [];
  private decorations = true;
  private readonly people: THREE.InstancedMesh;
  private readonly headlights: THREE.InstancedMesh;
  private readonly streetLamps: THREE.InstancedMesh;
  private readonly lampPoles: THREE.InstancedMesh;
  /** Old town and arm, see ROAD_LAMPS. */
  private readonly otherLamps: THREE.InstancedMesh[];
  private readonly nightGlows: THREE.InstancedMesh;
  /** 0.137: warm light pools on the street under powered lamps and headlight cones. */
  private readonly lampPools: THREE.InstancedMesh;
  /** 0.142: soft headlight cones on the road in front of moving cars at night. */
  private readonly carCones: THREE.InstancedMesh;
  /** 0.142: Ligne-claire architectural edge outlines merged into one LineSegments draw call. */
  private readonly buildingOutlines: THREE.LineSegments;
  private readonly outlineMat: THREE.LineBasicMaterial;
  private readonly outlineCache = new Map<string, Float32Array>();
  private readonly outlinePlacements: Array<{ key: string; x: number; y: number; z: number; scale: number; rotY: number; cell: number }> = [];
  /** 0.142: diorama roof details (HVAC, terrace planters, awnings), antennas and street crosswalks/markings. */
  private readonly roofDetails: THREE.InstancedMesh;
  private readonly roofMasts: THREE.InstancedMesh;
  private readonly streetMarks: THREE.InstancedMesh;
  private readonly streetSigns: THREE.InstancedMesh;
  private readonly streetPostboxes: THREE.InstancedMesh;
  private readonly streetPlanters: THREE.InstancedMesh;
  /** 0.182: hydrants, litter bins & bus shelters along lively street edges. */
  private readonly streetHydrants: THREE.InstancedMesh;
  private readonly streetBins: THREE.InstancedMesh;
  private readonly streetShelters: THREE.InstancedMesh;
  /** 0.161: handcrafted residential & small-commercial front yards (hedges, picket fences, flowerbeds). */
  private readonly homeLots: THREE.InstancedMesh;
  private readonly yardHedges: THREE.InstancedMesh;
  private readonly yardFences: THREE.InstancedMesh;
  private readonly yardFlowers: THREE.InstancedMesh;
  private readonly backyardPatios: THREE.InstancedMesh;
  private readonly backyardTables: THREE.InstancedMesh;
  private readonly backyardBeds: THREE.InstancedMesh;
  private readonly backyardTrees: THREE.InstancedMesh;
  private readonly backyardSheds: THREE.InstancedMesh;
  private readonly backyardGrills: THREE.InstancedMesh;
  private readonly upgradePools: THREE.InstancedMesh;
  private readonly upgradeSolars: THREE.InstancedMesh;
  private readonly upgradePavilions: THREE.InstancedMesh;
  private readonly upgradeGarages: THREE.InstancedMesh;
  private readonly upgradeGreenhouses: THREE.InstancedMesh;
  private readonly upgradeSitesP1: THREE.InstancedMesh;
  private readonly upgradeSitesP2: THREE.InstancedMesh;
  private readonly upgradeSitesP3: THREE.InstancedMesh;
  /** 0.137: park fountain water, tree wind, frame time for smoothing. */
  private readonly fountains: CityFountains;
  /** 0.137: Parkplatz bays and the parking search of city cars. */
  private readonly parking: CityParking;
  private readonly cityWind = { value: 0 };
  readonly wind = new WindField();
  readonly coast = new CoastDecor(this.cityWind);
  readonly powerLayer = new PowerLayer((index) => this.heightOf(index));
  /** The electricity view is open, or this plant is selected. */
  powerFocus = -1;
  private showPower = false;
  private showWind = false;
  private showTraffic = false;
  private readonly trafficLines = new TrafficLines();
  private readonly lineRoads: LineRoads = {
    graph: () => this.graph,
    point: (cell) => this.point(cell),
    height: (x, z, from, to, t) => this.roadTop(x, z, false) ?? this.driveHeight(from) + (this.driveHeight(to) - this.driveHeight(from)) * t,
  };
  private frameDt = 0.016;
  private readonly rain: THREE.InstancedMesh;
  private readonly rainDrops: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
  /** 0.207: Elevation-based snow precipitation above the snow line (simultaneous with valley rain). */
  private readonly snowFlakes: THREE.InstancedMesh;
  private readonly snowDrops: Array<{ x: number; y: number; z: number; size: number; speed: number; phase: number }> = [];
  private precipRainShown = 0;
  private precipSnowShown = 0;
  /** 0.207: Animated Ski Resort Layer (Sessellift, Schneekanone plumes, alpine staff, multiplayer snowboarders). */
  readonly skiResort = new SkiResortLayer();
  /** 0.210: Coastal breaking & peeling surf waves visible in City, Walk & Surf modes. */
  readonly surfWaves = new SurfWavesLayer();
  readonly jetskis = new JetskiLayer();
  readonly seaAnimals = new SeaAnimals(this.surfWaves);
  private readonly riders: { x: number; z: number }[] = [];
  /** Boarder of a friend that is being watched. */
  friendBoat: { x: number; z: number } | null = null;
  readonly waterPeople = new WaterPeopleLayer();
  readonly boatRoutes = new RouteLayer(nameSign);
  /** Boats steered by players, for the obstacles on the water. */
  readonly wakeBoats: { x: number; z: number }[] = [];
  private readonly boatSpots: JetskiSpot[] = [];
  private readonly rainRipples: THREE.InstancedMesh;
  private readonly ripplePool: Array<{ x: number; y: number; z: number; age: number; maxAge: number; maxScale: number }> = [];
  private readonly nightOutlineColor = new THREE.Color(0x0d152c);
  private pedestrians: Pedestrian[] = [];
  private beachCrowd: BeachVisitor[] = [];
  private tourists: TradeTourist[] = [];
  private readonly personBodies = new Map<PersonPose, THREE.InstancedMesh>();
  private readonly personHeads = new Map<PersonPose, THREE.InstancedMesh>();
  private readonly personBodySlot = new Map<PersonPose, number>();
  private readonly personHeadSlot = new Map<PersonPose, number>();
  /** Kenney Mini Characters: `${pose}:${variant}` full-body instances (no separate head). */
  private externalPeople = false;
  /** Kenney Watercraft boats swapped into cargo/fish/ferry InstancedMeshes. */
  private readonly peopleByKey = new Map<string, THREE.InstancedMesh>();
  private readonly peopleSlot = new Map<string, number>();
  private readonly towels: THREE.InstancedMesh;
  private readonly ambient: AmbientLayer;
  private readonly backyardLife = new CityBackyardLifeLayer();
  private readonly constructionVans = new ConstructionVanLayer();
  readonly stormFx = new StormFxLayer();
  private stormState: StormSnapshot | null = null;
  private stormDamaged: readonly DamagedBuilding[] = [];
  private stormWorkers: readonly StormRepairWorker[] = [];
  stormDikeKind: number = ServiceKind.Dike;
  private stormWindClock = 0;
  private readonly wildlife = new WildlifeLayer();
  readonly hunting = new HuntingLayer();
  readonly shot = new ShotEffect();
  private readonly farmWorkers = new FarmWorkerLayer();
  private readonly incidents = new CityIncidentLayer();
  private activeParkPoliceCalls = 0;
  private lastPoliceStatus: PoliceIncidentStatus = { activeAccidents: 0, activeParkCalls: 0, waitingIncidents: 0, overloaded: false, noStation: false };
  private backyardSpots: BackyardSpot[] = [];
  private farmSpots: FarmSpot[] = [];
  private readonly lumber: LumberLayer;
  private readonly goods: GoodsPops;
  private readonly hires: HireFlight;
  private readonly buildingAnim: BuildingAnimLayer;
  private readonly buildFx: BuildFxLayer;
  private readonly sites: BuildSites;
  private readonly trucks: TruckLayer;
  readonly trains: MonorailLayer;
  private readonly railPassengers: PassengerView[] = [];
  private ambientStamp = "";
  private ambientPlannedAt = 0;
  private population = 0;
  private readonly umbrellas: THREE.InstancedMesh;
  private readonly smileys: THREE.InstancedMesh;
  /** Things people on the street carry or lead: umbrella, shopping bag, dog; speech bubbles while chatting. */
  private readonly handUmbrellas: THREE.InstancedMesh;
  private readonly shoppingBags: THREE.InstancedMesh;
  private readonly dogs: THREE.InstancedMesh;
  private readonly streetCrowd = new StreetCrowd();
  private readonly greens = new CityGreens();
  /** How much is going on in the street by the clock: the rush hours stand out, but the whole day is lively. */
  private bustle = 0.5;
  private readonly bikes: THREE.InstancedMesh;
  private readonly cafes: THREE.InstancedMesh[];
  private cafesDrawn = "";
  private readonly talkBubbles: THREE.InstancedMesh;
  private readonly smileyDummy = new THREE.Object3D();
  private climateStamp = "";
  private streetActivity = 0.4;
  private nightLit = false;
  get isNight(): boolean { return this.nightLit; }
  private rainyPace = 1;
  private readonly buildings: THREE.InstancedMesh;
  private readonly services: THREE.InstancedMesh;
  private readonly curbs: THREE.InstancedMesh;
  private readonly asphalt: THREE.InstancedMesh;
  private readonly markings: THREE.InstancedMesh;
  private readonly zones: TerrainOverlayMesh;
  private readonly power: TerrainOverlayMesh;
  private readonly water: TerrainOverlayMesh;
  private readonly dataOverlay: TerrainOverlayMesh;
  private readonly preview: THREE.InstancedMesh;
  /** Range of the service being placed, draped over the hills. */
  private readonly rangeArea = new RangeArea();
  private readonly births = new Map<number, number>();
  /** Lots where a building is going up in a scaffold: when it started, and the floor in hand. */
  private readonly rising = new Map<number, { at: number; floor: number }>();
  private readonly locks: THREE.InstancedMesh;
  /** Der Spieler am Boden (zu Fuß, Pitbike, Bagger): Leute und Autos reagieren auf ihn. */
  private traveller: { x: number; z: number; vx: number; vz: number; wide: number; foot: boolean } | null = null;
  private readonly carMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly carSlots = new Map<string, number>();
  /** Eigener Fuhrpark: je Modell feste Teile und einfärbbarer Lack als eigene InstancedMeshes. */
  private readonly fleetMeshes = new Map<string, { parts: { mesh: THREE.InstancedMesh; tinted: boolean }[]; wheels: THREE.InstancedMesh | null; radius: number; count: number; size: [number, number, number] }>();
  private readonly corners: THREE.InstancedMesh;
  private readonly cornerCurbs: THREE.InstancedMesh;
  /** Kenney City Kit (Roads) tiles; empty until loaded (procedural boxes are the fallback). */
  private readonly roadTiles = new Map<RoadTileKind, THREE.InstancedMesh>();
  private readonly roadTileSlots = new Map<RoadTileKind, number>();
  private readonly roadTileRamps = new Map<RoadTileKind, THREE.InstancedBufferAttribute>();
  private readonly roadTileDiags = new Map<RoadTileKind, THREE.InstancedBufferAttribute>();
  private roadTilesReady = false;
  private readonly cables: THREE.InstancedMesh;
  private readonly poles: THREE.InstancedMesh;
  private readonly pipeMesh: THREE.InstancedMesh;
  private readonly roofs: THREE.InstancedMesh;
  private readonly treeMeshes = new Map<string, THREE.InstancedMesh>();
  private natureLod: NatureLod | null = null;
  private readonly farPeople = new FarShapes(15);
  private readonly farWheels = new FarShapes(26);
  /** People on lifts, runs and jetskis: about 15,000 triangles each up close, a tenth of that from afar. */
  private guestLod: NatureLod | null = null;
  private readonly guests: THREE.InstancedMesh[] = [];
  /** x: fully hidden below this view depth, y: fully visible above (0 = off). */
  private readonly treeFade = { value: new THREE.Vector2(0, 0) };
  private readonly focus = new THREE.Vector3();
  private readonly treeSlots = new Map<string, number>();
  /** @deprecated kept for groundError scan until rockMeshes fully replace it */
  private readonly stones: THREE.InstancedMesh;
  private readonly rockMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly rockSlots = new Map<string, number>();
  private readonly lakes: THREE.InstancedMesh;
  private readonly ground: THREE.Mesh;
  private readonly terrainChunks: TerrainChunkManager;
  /** City state the ski resort and the surf breaks were last built from. */
  private scanned: { city: CityState | null; revision: number; people: number; tick: number; terrain: number } = { city: null, revision: -1, people: -1, tick: -1, terrain: -1 };
  private readonly brushPreview = new TerrainBrushPreview();
  private readonly plot: THREE.LineSegments;
  private groundStamp = "";
  /** Terrain without roads and buildings: tells a new island from a new road. */
  private islandStamp = "";
  private readonly models = new Map<string, THREE.InstancedMesh>();
  private readonly modelSlot = new Map<string, number>();
  private readonly buildingMat: THREE.Material;
  private readonly seaMaterial: THREE.ShaderMaterial;
  private seaTime = 0;
  private cloudDark = 0;
  private readonly fairyLights = new FairyLights();
  private readonly neonSigns = new NeonSigns();
  /** Northern lights tonight, whatever the calendar says (dev menu). */
  northern = false;
  private readonly idleBadges: THREE.Sprite[] = [];
  private readonly jobBadges: THREE.Sprite[] = [];
  private readonly utilityBadges: THREE.Sprite[] = [];
  private readonly powerOutBadges: THREE.Sprite[] = [];
  private readonly waterOutBadges: THREE.Sprite[] = [];
  private readonly idleMaterial: THREE.SpriteMaterial;
  private readonly jobMaterial: THREE.SpriteMaterial;
  /** 0.138.1: last camera position, so floating badges shrink when the camera is close. */
  private readonly camPos = new THREE.Vector3(0, 400, 0);
  private readonly utilityMaterial: THREE.SpriteMaterial;
  private readonly powerOutMaterial: THREE.SpriteMaterial;
  private readonly waterOutMaterial: THREE.SpriteMaterial;
  private badgeTime = 0;
  private walking = false;
  private readonly hover: THREE.LineLoop;
  private readonly peerMarks: THREE.Group[] = [];
  private readonly graph = new Map<number, number[]>();
  private roadList: number[] = [];
  private animTick = 0;
  private shown: CityState | null = null;
  private walkers: Walker[] = [];
  private roadStamp = "";
  private syncRev = -1;
  /** 0.141.1: road network version, connected components and destination road cells (cached). */
  private graphVersion = 0;
  private roadComp = new Map<number, number>();
  private destCells: number[] = [];
  private destSet = new Set<number>();
  /** Where people on foot want to go: road cell plus the building or park beside it. */
  private readonly pedPlaces: Record<"shop" | "home" | "park" | "school", { road: number; cell: number }[]> = { shop: [], home: [], park: [], school: [] };
  private pedById = new Map<string, Pedestrian>();
  /** Somebody is on a crossing right now (cars only look for them then). */
  private pedCrossing = false;
  private rainyWalk = false;
  private destStamp = "";
  private destCheckedAt = 0;
  private routeCache = new Map<string, number[] | null>();
  private planBudget = 0;
  /** Signature of everything the static grid pass draws; unchanged ticks skip the rebuild. */
  private staticStamp = "";
  /** Instances still popping in; animated in place instead of a full rebuild per frame. */
  private birthSlots: { mesh: THREE.InstancedMesh; slot: number; x: number; y: number; z: number; rotY: number; color: number; cell: number; base: number }[] = [];
  private traffic: Uint8Array<ArrayBufferLike> = new Uint8Array(CAP);
  private readonly planes: THREE.InstancedMesh;
  private readonly planesGrounded: THREE.InstancedMesh;
  private readonly planeNavLights: THREE.InstancedMesh;
  private readonly cargoBoats: THREE.InstancedMesh;
  private readonly fishBoats: THREE.InstancedMesh;
  private readonly ferryBoats: THREE.InstancedMesh;
  private readonly sailBoats: THREE.InstancedMesh;
  /** 0.181: small decorative sailboats far out on the open sea (medium/high only). */
  private readonly offshoreSails: THREE.InstancedMesh;
  private offshore: { x: number; z: number; phase: number }[] = [];
  private readonly roadEndCaps: THREE.InstancedMesh;
  private readonly grassWindTime = { value: 0 };
  private readonly cranes: THREE.InstancedMesh;
  private readonly wheelRims: THREE.InstancedMesh;
  private wheelCells: number[] = [];
  private readonly wakes: THREE.InstancedMesh;
  private readonly harborWakeRings: THREE.InstancedMesh;
  private readonly boatNavLights: THREE.InstancedMesh;
  private readonly tufts: THREE.InstancedMesh;
  private readonly beachStones: THREE.InstancedMesh;
  private readonly beachGrass: THREE.InstancedMesh;
  private readonly beachPilings: THREE.InstancedMesh;
  private readonly beachParasols: THREE.InstancedMesh;
  /** 0.161 + 0.175: lake & sheltered-coastline reeds, larger wooden piers, rustic footbridges & rich wilderness flora. */
  private readonly shoreReeds: THREE.InstancedMesh;
  private readonly waterLilies: THREE.InstancedMesh;
  private readonly shorePiers: THREE.InstancedMesh;
  private readonly rusticBridges: THREE.InstancedMesh;
  private readonly wildBushes: THREE.InstancedMesh;
  private readonly wildFlowers: THREE.InstancedMesh;
  private readonly wildFerns: THREE.InstancedMesh;
  private harborWakePuffs: { x: number; z: number; vx: number; vz: number; yaw: number; age: number; maxAge: number; scale0: number }[] = [];
  private harborWakeTimer = 0;
  private lastNightAmt = 0;
  private flights: Flight[] = [];
  private boats: HarborBoat[] = [];
  private seaLanes: BoatRoute[] = [];
  private boatKey = "";
  private boatRev = -1;
  private boatLevel = "";
  private readonly boatPose: BoatPose = { x: 0, z: 0, rot: 0, speed: 0 };
  private flightTime = 0;
  private landMap: THREE.DataTexture | null = null;
  /** Wooden feedback board (Bürger-Meinungen), placed near Rathaus/Park/road. */
  private readonly noticeBoard: THREE.Mesh;
  private readonly noticeRay = new THREE.Raycaster();
  private readonly noticeNdc = new THREE.Vector2();
  private readonly peerGhostMat = new THREE.Matrix4();
  private readonly peerGhostColor = new THREE.Color();
  private readonly pickResBox = new THREE.Box3();
  private readonly pickResHit = new THREE.Vector3();
  private noticeCell = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.quality = gfxProfile(loadGfxPreset(), window.devicePixelRatio || 1);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.fx = new StyleFx(this.renderer);
    this.fx.low = this.quality.level === "low";
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(0x7eb3d8);
    this.fog = new THREE.Fog(0x3f8fc8, 3200, 7800);
    this.scene.fog = this.fog;

    this.hemi = new THREE.HemisphereLight(0xfff6ea, 0x4d6a40, 1.05);
    this.sun = new THREE.DirectionalLight(0xfff3d6, 1.85);
    this.sun.target.position.set(0, 0, 0);
    this.configureSunShadow();
    this.fill = new THREE.DirectionalLight(0xb7d4e8, 0.28);
    this.fill.target.position.set(0, 0, 0);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);

    this.atmosphere = createAtmosphere();
    this.atmosphere.clouds.visible = this.quality.clouds;
    this.atmosphere.stars.visible = this.quality.stars;
    this.scene.add(this.atmosphere.sky, this.atmosphere.clouds, this.atmosphere.stars, this.atmosphere.moon, this.atmosphere.moonHalo, this.atmosphere.sunDisc);

    const sea = new THREE.PlaneGeometry(8400, 8400, this.quality.seaSegments, this.quality.seaSegments);
    sea.rotateX(-Math.PI / 2);
    this.seaMaterial = seaMaterial();
    // 0.138.1: the sea reflects the city light map at night.
    this.seaMaterial.uniforms.uGlowMap = this.glow.uniforms.uGlowMap;
    this.seaMaterial.uniforms.uGlowRect = this.glow.uniforms.uGlowRect;
    this.seaMaterial.uniforms.uGlowNight = this.glow.uniforms.uGlowNight;
    const ocean = new THREE.Mesh(sea, this.seaMaterial);
    ocean.position.y = -0.32;
    ocean.frustumCulled = false;
    ocean.receiveShadow = this.quality.shadows;
    this.scene.add(ocean, this.fairyLights.group, this.neonSigns.group);
    this.ground = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
    );
    {
      const groundMat = this.ground.material as THREE.MeshStandardMaterial;
      this.terrainDetail.value = this.quality.level === "low" ? 0 : 1;
      groundMat.onBeforeCompile = (shader) => {
        glowCompile(shader, this.glow.uniforms, 0.30, 0.016);
        shader.uniforms.uTerrainDetail = this.terrainDetail;
        shader.uniforms.uSeaTime = this.cityWind;
        shader.uniforms.uShore = this.seaMaterial.uniforms.uLand;
        shader.uniforms.uShoreHalf = this.seaMaterial.uniforms.uMapHalf;
        shader.uniforms.uSeaNight = this.seaMaterial.uniforms.uNight;
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
             varying vec3 vTerrWorld;
             varying vec3 vTerrNorm;`,
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
             vTerrWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
             vTerrNorm = normalize(mat3(modelMatrix) * objectNormal);`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform float uTerrainDetail;
             uniform float uSeaTime;
             uniform sampler2D uShore;
             uniform float uShoreHalf;
             uniform float uSeaNight;
             ${WASH_GLSL}
             varying vec3 vTerrWorld;
             varying vec3 vTerrNorm;
             float tHash(vec2 p) {
               return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
             }
             float tNoise(vec2 p) {
               vec2 i = floor(p);
               vec2 f = fract(p);
               vec2 u = f * f * (3.0 - 2.0 * f);
               return mix(
                 mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
                 mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
                 u.y
               );
             }`,
          )
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
             if (uTerrainDetail > 0.01) {
               float tDist = length(vTerrWorld - cameraPosition);
               float tMacroFade = (1.0 - smoothstep(130.0, 380.0, tDist)) * uTerrainDetail;
               float tNearFade = (1.0 - smoothstep(26.0, 125.0, tDist)) * uTerrainDetail;
               vec2 wp = vTerrWorld.xz;
               float nMacro = tNoise(wp * 0.075);
               float nMid = tNoise(wp * 0.29 + vec2(11.3, 4.7));
               float nFine = tNoise(wp * 1.45 + vec2(3.1, 7.9));
               float cMax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
               float cMin = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
               float cSat = cMax > 0.001 ? (cMax - cMin) / cMax : 0.0;
               float cLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
               float isSnow = smoothstep(0.70, 0.84, cLuma) * (1.0 - smoothstep(0.09, 0.20, cSat));
               float isGrass = smoothstep(0.015, 0.07, diffuseColor.g - diffuseColor.r) * smoothstep(0.03, 0.11, diffuseColor.g - diffuseColor.b) * (1.0 - isSnow);
               float isSand = smoothstep(0.56, 0.72, diffuseColor.r) * smoothstep(0.04, 0.14, diffuseColor.r - diffuseColor.b) * (1.0 - isGrass) * (1.0 - isSnow);
               float isRock = clamp((1.0 - smoothstep(0.76, 0.92, vTerrNorm.y)) + (1.0 - isSnow) * (1.0 - isGrass) * (1.0 - isSand) * 0.65, 0.0, 1.0);
               // Grass: 3-4 organic meadow patches (lush, olive, warm dry) + fine close-up blade striations
               if (isGrass > 0.01) {
                 float patchTone = nMacro * 0.65 + nMid * 0.35;
                 vec3 lush = diffuseColor.rgb * vec3(0.88, 1.07, 0.86);
                 vec3 dryPatch = diffuseColor.rgb * vec3(1.12, 1.03, 0.82);
                 vec3 deepMeadow = diffuseColor.rgb * vec3(0.82, 0.94, 0.78);
                 vec3 gCol = mix(deepMeadow, lush, smoothstep(0.22, 0.58, patchTone));
                 gCol = mix(gCol, dryPatch, smoothstep(0.64, 0.88, patchTone) * 0.68);
                 float blades = (tNoise(vec2(wp.x * 2.4, wp.y * 4.2) + nMid * 1.4) - 0.5) * 0.14 + (nFine - 0.5) * 0.08;
                 gCol *= 1.0 + blades * tNearFade;
                 diffuseColor.rgb = mix(diffuseColor.rgb, gCol, isGrass * max(tMacroFade * 0.85, tNearFade));
               }
               // Snow: wind-drift ripples, cool blue hollow shading, and subtle sun sparkle
               if (isSnow > 0.01) {
                 float drift = tNoise(vec2(wp.x * 0.22 + wp.y * 0.08, wp.y * 0.55));
                 // Single round crystals instead of lit squares, only close to the camera
                 vec2 gp = wp * 5.5;
                 vec2 gi = floor(gp);
                 vec2 gc = vec2(tHash(gi + 3.7), tHash(gi + 9.1)) * 0.6 + 0.2;
                 float sparkle = step(0.93, tHash(gi)) * (1.0 - smoothstep(0.05, 0.16, length(fract(gp) - gc))) * 0.5 * (1.0 - smoothstep(8.0, 34.0, tDist));
                 vec3 coolHollow = vec3(0.80, 0.88, 0.98);
                 vec3 sCol = mix(coolHollow, diffuseColor.rgb * 1.03, smoothstep(0.22, 0.72, drift));
                 // The warm sun and the green bounce light would turn snow beige
                 sCol = sCol * vec3(1.08, 1.17, 1.34) + vec3(sparkle);
                 diffuseColor.rgb = mix(diffuseColor.rgb, sCol, isSnow * max(tMacroFade * 0.75, tNearFade));
               }
               // Sand: soft wind ripples & fine grain
               if (isSand > 0.01) {
                 float ripple = sin(wp.x * 1.3 + wp.y * 0.6 + nMid * 3.0) * 0.035;
                 float grain = (nFine - 0.5) * 0.09;
                 diffuseColor.rgb *= 1.0 + (ripple + grain) * isSand * tNearFade;
                 // Where the open sea runs up: dark wet sand, a shining film of water and its edge of foam
                 if (vTerrWorld.y < 0.3 && tDist < 420.0) {
                   float sea = texture2D(uShore, (wp + uShoreHalf) / (uShoreHalf * 2.0)).g * isSand;
                   float y = vTerrWorld.y + (nMid - 0.5) * 0.03 + (tNoise(wp * 0.31) - 0.5) * 0.09;
                   float reach = washHeight(wp, uSeaTime);
                   float damp = 1.0 - smoothstep(0.02, 0.17, y);
                   diffuseColor.rgb *= 1.0 - damp * sea * vec3(0.24, 0.22, 0.17);
                   float film = smoothstep(0.012, -0.03, y - reach) * sea;
                   vec3 skin = mix(diffuseColor.rgb * vec3(0.72, 0.92, 0.9), vec3(0.3, 0.72, 0.7) * mix(1.0, 0.3, uSeaNight), 0.35 + 0.35 * smoothstep(0.0, 0.12, reach - y));
                   diffuseColor.rgb = mix(diffuseColor.rgb, skin, film * 0.8);
                   float rimW = 0.014 + 0.012 * nFine;
                   float rim = smoothstep(rimW, 0.0, abs(y - reach + 0.006)) * smoothstep(0.25, 0.6, nFine * 0.6 + nMid * 0.5);
                   float veil = film * smoothstep(0.62, 0.86, tNoise(wp * 1.3 + uSeaTime * 0.1)) * 0.5;
                   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.99, 1.0) * mix(1.0, 0.62, uSeaNight), max(rim, veil) * sea * 0.85);
                 }
               }
               // Rock: craggy strata & mineral speckle
               if (isRock > 0.01) {
                 float strata = (tNoise(vec2(wp.x * 0.45, vTerrWorld.y * 1.6 + nMid)) - 0.5) * 0.22;
                 float speck = (nFine - 0.5) * 0.14;
                 diffuseColor.rgb *= 1.0 + (strata + speck) * isRock * max(tMacroFade * 0.6, tNearFade);
               }
             }`,
          );
        seasonCompile(shader, "ground");
      };
      groundMat.customProgramCacheKey = () => "cityline-ground-glow-detail-v5";
    }
    this.ground.frustumCulled = false;
    this.ground.renderOrder = 1;
    this.ground.receiveShadow = true;
    this.ground.visible = false;
    this.terrainChunks = new TerrainChunkManager(this.ground.material as THREE.MeshStandardMaterial, this.wind);
    this.terrainChunks.setReceiveShadow(this.quality.shadows);
    this.plot = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x6a7a48, transparent: true, opacity: 0.08 }),
    );
    this.plot.frustumCulled = false;
    this.scene.add(this.ground, this.terrainChunks.group, this.brushPreview.group, this.skiResort.group, this.surfWaves.group, this.trafficLines.group, this.jetskis.group, this.seaAnimals.group, this.waterPeople.group, this.boatRoutes.group, this.plot, this.backyardLife.group, this.constructionVans.group, this.wildlife.group, this.hunting.group, this.shot.group, this.farmWorkers.group, this.incidents.group, this.stormFx.group);

    const lit = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.04 });
    lit.shadowSide = THREE.FrontSide;
    const flat = (color: number, opacity = 1) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: false,
      });

    // 0.303.46: Bordsteine und Asphalt starten klein und wachsen bei Bedarf (instanceGrow).
    this.curbs = mesh(new THREE.BoxGeometry(1, 1, 1), lit, 2048);
    this.asphalt = mesh(new THREE.BoxGeometry(1, 1, 1), lit, 2048);
    this.markings = mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xeae3d4,
        transparent: true,
        opacity: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    this.buildings = mesh(new THREE.BoxGeometry(1, 1, 1), lit);
    this.services = mesh(new THREE.CylinderGeometry(0.5, 0.55, 1, 10), lit);
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    this.zones = new TerrainOverlayMesh(0.42, 2);
    const pad = new THREE.BoxGeometry(1, 1, 1);
    this.power = new TerrainOverlayMesh(0.72, 3);
    this.water = new TerrainOverlayMesh(0.70, 3);
    this.preview = mesh(pad, flat(0xffffff, 1));
    this.dataOverlay = new TerrainOverlayMesh(0.72, 3);
    this.preview.renderOrder = 12;
    this.locks = mesh(plane, flat(0xff9a3c, 0.45));
    const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.18 });
    for (const model of buildCarModels()) {
      const instances = new THREE.InstancedMesh(model.geometry, carMat, 80);
      instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
      instances.count = 0;
      instances.frustumCulled = false;
      this.carMeshes.set(model.key, instances);
      this.carSlots.set(model.key, 0);
      this.scene.add(instances);
    }
    this.people = mesh(new THREE.CapsuleGeometry(0.28, 0.85, 3, 6), lit, 8);
    const personMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.04 });
    const personCap = 192;
    for (const model of buildPersonModels()) {
      const bodies = new THREE.InstancedMesh(model.body, personMat, personCap);
      bodies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(personCap * 3), 3);
      bodies.count = 0;
      bodies.frustumCulled = false;
      const heads = new THREE.InstancedMesh(model.head, personMat, personCap);
      heads.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(personCap * 3), 3);
      heads.count = 0;
      heads.frustumCulled = false;
      this.personBodies.set(model.key, bodies);
      this.personHeads.set(model.key, heads);
      this.personBodySlot.set(model.key, 0);
      this.personHeadSlot.set(model.key, 0);
      this.scene.add(bodies, heads);
    }
    this.ambient = new AmbientLayer(this.scene);
    this.lumber = new LumberLayer(this.scene);
    this.goods = new GoodsPops(this.scene);
    this.hires = new HireFlight(this.scene);
    this.trucks = new TruckLayer(this.scene);
    this.buildingAnim = new BuildingAnimLayer(this.scene);
    this.buildFx = new BuildFxLayer(this.scene);
    this.sites = new BuildSites(this.scene);
    this.fountains = new CityFountains(this.scene);
    this.parking = new CityParking(this.scene);
    this.trains = new MonorailLayer(this.scene);
    this.towels = mesh(buildTowelGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 48);
    this.umbrellas = mesh(buildUmbrellaGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 24);
    const smileMap = smileyTexture();
    this.smileys = mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({ map: smileMap, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      80,
    );
    const prop = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    this.handUmbrellas = mesh(handUmbrellaGeometry(), prop(), 96);
    this.shoppingBags = mesh(shoppingBagGeometry(), prop(), 64);
    this.dogs = mesh(dogGeometry(), prop(), 70);
    this.bikes = mesh(bikeGeometry(), prop(), 40);
    this.cafes = [0, 1].map((look) => mesh(cafeGeometry(look), prop(), 240));
    this.talkBubbles = mesh(
      new THREE.PlaneGeometry(0.62, 0.52),
      new THREE.MeshBasicMaterial({ map: talkTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      40,
    );
    this.headlights = mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      320,
    );
    this.lampPoles = mesh(buildStreetLampPoleGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.22 }), 400);
    this.otherLamps = [buildOldLampGeometry(), buildArmLampGeometry()].map((geometry) => mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), 64));
    this.streetLamps = mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      400,
    );
    // 0.138.1: soft volumetric halos (bright in the middle, fading to the rim) instead of hard-edged balls.
    this.nightGlows = mesh(new THREE.PlaneGeometry(2, 2), haloMaterial(0.42), 700);
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    // Lichtkreise ein Stück zur Kamera ziehen: sonst schneidet unebener Boden harte Kanten hinein.
    poolMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * (1.0 - 0.25 / max(1.0, length(mvPosition.xyz))), 1.0);
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
      );
    };
    this.lampPools = mesh(poolGeo, poolMat, 560);
    this.lampPools.renderOrder = 2;
    this.carCones = mesh(
      poolGeo,
      new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xffe4a8, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending }),
      80,
    );
    this.carCones.renderOrder = 2;
    this.outlineMat = new THREE.LineBasicMaterial({ color: 0x242840, transparent: true, opacity: 0.34, depthWrite: false });
    this.outlineMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
mvPosition.xyz += normalize(-mvPosition.xyz) * 0.045;
gl_Position = projectionMatrix * mvPosition;`,
      );
    };
    this.outlineMat.customProgramCacheKey = () => "cityline-outline-bias";
    this.buildingOutlines = new THREE.LineSegments(new THREE.BufferGeometry(), this.outlineMat);
    this.buildingOutlines.frustumCulled = false;
    this.buildingOutlines.renderOrder = 1;
    const detailMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    this.skateparks.material.onBeforeCompile = (shader) => glowCompile(shader, this.glow.uniforms, 0.34, 0.012);
    this.skateparks.material.customProgramCacheKey = () => "cityline-skatepark-glow";
    detailMat.onBeforeCompile = (shader) => glowCompile(shader, this.glow.uniforms, 0.22, 0.01);
    seasonCaps(detailMat, "cityline-detail-glow");
    this.roofDetails = mesh(new THREE.BoxGeometry(1, 1, 1), detailMat, 1400);
    this.roofMasts = mesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 5), detailMat, 400);
    const streetMarkMat = new THREE.MeshStandardMaterial({
      roughness: 0.88,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    streetMarkMat.onBeforeCompile = (shader) => glowCompile(shader, this.glow.uniforms, 0.42, 0.022);
    streetMarkMat.customProgramCacheKey = () => "cityline-streetmark-glow";
    this.streetMarks = mesh(new THREE.BoxGeometry(1, 1, 1), streetMarkMat, 6000);
    const streetFurnMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
    streetFurnMat.onBeforeCompile = (shader) => glowCompile(shader, this.glow.uniforms, 0.34, 0.015);
    seasonCaps(streetFurnMat, "cityline-streetfurn-glow");
    this.streetSigns = mesh(buildBusStopSignGeometry(), streetFurnMat, 180);
    this.streetPostboxes = mesh(buildPostboxGeometry(), streetFurnMat, 180);
    this.streetPlanters = mesh(buildStreetPlanterGeometry(), streetFurnMat, 320);
    this.streetHydrants = mesh(buildHydrantGeometry(), streetFurnMat, 160);
    this.streetBins = mesh(buildLitterBinGeometry(), streetFurnMat, 160);
    this.streetShelters = mesh(buildBusShelterGeometry(), streetFurnMat, 90);
    this.homeLots = mesh(buildHomeLotGeometry(), streetFurnMat, 2600);
    this.yardHedges = mesh(buildYardHedgeGeometry(), streetFurnMat, 1800);
    this.yardFences = mesh(buildYardFenceGeometry(), streetFurnMat, 1800);
    this.yardFlowers = mesh(buildYardFlowerbedGeometry(), streetFurnMat, 900);
    this.backyardPatios = mesh(buildBackyardPatioGeometry(), streetFurnMat, 900);
    this.backyardTables = mesh(buildBackyardUmbrellaTableGeometry(), streetFurnMat, 700);
    this.backyardBeds = mesh(buildBackyardRaisedBedGeometry(), streetFurnMat, 700);
    this.backyardTrees = mesh(buildBackyardTreeGeometry(), streetFurnMat, 700);
    this.backyardSheds = mesh(buildBackyardShedGeometry(), streetFurnMat, 500);
    this.backyardGrills = mesh(buildBackyardGrillBenchGeometry(), streetFurnMat, 600);
    this.upgradePools = mesh(buildUpgradePoolGeometry(), streetFurnMat, 400);
    this.upgradeSolars = mesh(buildUpgradeSolarGeometry(), streetFurnMat, 400);
    this.upgradePavilions = mesh(buildUpgradePavilionGeometry(), streetFurnMat, 400);
    this.upgradeGarages = mesh(buildUpgradeGarageGeometry(), streetFurnMat, 400);
    this.upgradeGreenhouses = mesh(buildUpgradeGreenhouseGeometry(), streetFurnMat, 400);
    this.upgradeSitesP1 = mesh(buildUpgradeSitePhase1Geometry(), streetFurnMat, 200);
    this.upgradeSitesP2 = mesh(buildUpgradeSitePhase2Geometry(), streetFurnMat, 200);
    this.upgradeSitesP3 = mesh(buildUpgradeSitePhase3Geometry(), streetFurnMat, 200);
    const planeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.16 });
    this.planes = mesh(buildPlaneGeometry(false), planeMat, 24);
    this.planesGrounded = mesh(buildPlaneGeometry(true), planeMat, 24);
    this.planeNavLights = mesh(
      new THREE.SphereGeometry(0.16, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      128,
    );
    this.planeNavLights.renderOrder = 3;
    const boatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.12 });
    boatMat.onBeforeCompile = (shader) => {
      nightWindowCompile(shader);
      shader.uniforms.uNightWindows = this.windowNight;
    };
    boatMat.customProgramCacheKey = () => "cityline-boat-night-win";
    this.cargoBoats = mesh(buildBoatGeometry("cargo"), boatMat, 16);
    this.fishBoats = mesh(buildBoatGeometry("fish"), boatMat, 16);
    this.ferryBoats = mesh(buildBoatGeometry("ferry"), boatMat, 12);
    this.sailBoats = mesh(buildBoatGeometry("sail"), boatMat, 16);
    this.offshoreSails = mesh(buildBoatGeometry("sail"), boatMat, 4);
    this.scene.add(this.offshoreSails);
    // Rounded cul-de-sac / turnaround cap for isolated road cells (matches Kenney asphalt + pale sidewalk rim)
    {
      const capGeo = compose([
        { shape: "cyl", x: 0, y: 0.07, z: 0, sx: CELL_SIZE * 0.46, sy: 0.14, sz: CELL_SIZE * 0.46, color: 0xc8c6be },
        { shape: "cyl", x: 0, y: 0.12, z: 0, sx: CELL_SIZE * 0.36, sy: 0.08, sz: CELL_SIZE * 0.36, color: 0x7e838a },
      ]);
      this.roadEndCaps = mesh(capGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 }), 320);
    }
    this.cranes = mesh(buildCraneGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.18 }), 8);
    this.wheelRims = mesh(buildWheelRimGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 }), 4);
    this.noticeBoard = new THREE.Mesh(
      noticeBoardGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    );
    this.noticeBoard.castShadow = this.quality.shadows;
    this.noticeBoard.receiveShadow = this.quality.shadows;
    this.noticeBoard.visible = false;
    this.scene.add(this.noticeBoard);
    this.wakes = mesh(
      buildWakeGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
      24,
    );
    const tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.grassWindTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uWindTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
           vec3 instP = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float sway = sin(uWindTime * 1.9 + instP.x * 0.24 + instP.z * 0.19) * 0.11 * max(0.0, position.y);
           transformed.x += sway;
           transformed.z += sway * 0.55;
           #endif`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        // 0.170: Keep thin translucent grass blades lit from above on both faces instead of flipping normal to -Y.
        normal = normalize(vNormal);`
      );
    };
    tuftMat.customProgramCacheKey = () => "cityline-grass-tuft-sway-v2";
    seasonCaps(tuftMat, "cityline-grass-tuft-sway-v2");
    this.tufts = mesh(buildGrassTuftGeometry(), tuftMat, 1600);
    const wakeTexCanvas = document.createElement("canvas");
    wakeTexCanvas.width = 64;
    wakeTexCanvas.height = 64;
    const wg = wakeTexCanvas.getContext("2d")!;
    const wgrad = wg.createRadialGradient(32, 32, 8, 32, 32, 31);
    wgrad.addColorStop(0, "rgba(230,246,255,0)");
    wgrad.addColorStop(0.5, "rgba(240,250,255,0.22)");
    wgrad.addColorStop(0.75, "rgba(255,255,255,0.68)");
    wgrad.addColorStop(1, "rgba(230,246,255,0)");
    wg.fillStyle = wgrad;
    wg.fillRect(0, 0, 64, 64);
    const wakeTex = new THREE.CanvasTexture(wakeTexCanvas);
    wakeTex.colorSpace = THREE.SRGBColorSpace;
    this.harborWakeRings = mesh(
      new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: wakeTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.56 }),
      96,
    );
    this.harborWakeRings.renderOrder = 2;
    this.boatNavLights = mesh(
      new THREE.SphereGeometry(0.14, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      96,
    );
    this.boatNavLights.renderOrder = 5;
    const beachMat = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 }), "beach");
    this.beachStones = mesh(buildBeachStoneGeometry(), beachMat, 260);
    this.beachGrass = mesh(buildBeachGrassGeometry(), beachMat, 320);
    this.beachPilings = mesh(buildBeachPilingGeometry(), beachMat, 140);
    this.beachParasols = mesh(buildBeachParasolGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }), 90);
    this.shoreReeds = mesh(buildShoreReedGeometry(), beachMat, 520);
    this.waterLilies = mesh(buildWaterLilyGeometry(), beachMat, 360);
    this.shorePiers = mesh(buildShorePierGeometry(), beachMat, 80);
    this.rusticBridges = mesh(buildRusticWoodBridgeGeometry(), beachMat, 64);
    const floraMat = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide }), "flora");
    this.wildBushes = mesh(buildWildBushGeometry(), beachMat, 1400);
    this.wildFlowers = mesh(buildWildFlowerGeometry(), beachMat, 1200);
    this.wildFerns = mesh(buildFernGeometry(), floraMat, 1200);
    // 0.303.47: slightly thicker, brighter and less transparent rain so it reads against the darker storm sky.
    const rainGeo = new THREE.BoxGeometry(0.07, 1, 0.07);
    this.rain = new THREE.InstancedMesh(
      rainGeo,
      new THREE.MeshBasicMaterial({ color: 0xeaf5ff, transparent: true, opacity: 0.72, depthWrite: false }),
      700,
    );
    for (let i = 0; i < 700; i += 1) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 92,
        y: Math.random() * 48,
        z: (Math.random() - 0.5) * 92,
        len: 2.8 + (i % 5) * 0.45,
        speed: 46 + (i % 5) * 6,
      });
    }
    this.rain.count = 700;
    this.rain.visible = false;
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 8;
    const snowGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.snowFlakes = new THREE.InstancedMesh(
      snowGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, depthWrite: false }),
      420,
    );
    for (let i = 0; i < 420; i += 1) {
      this.snowDrops.push({
        x: (Math.random() - 0.5) * 96,
        y: Math.random() * 44,
        z: (Math.random() - 0.5) * 96,
        size: 0.65 + (i % 5) * 0.22,
        speed: 7.5 + (i % 6) * 1.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.snowFlakes.count = 420;
    this.snowFlakes.visible = false;
    this.snowFlakes.frustumCulled = false;
    this.snowFlakes.renderOrder = 8;
    this.scene.add(this.snowFlakes);
    const rippleGeo = new THREE.RingGeometry(0.32, 0.48, 16);
    rippleGeo.rotateX(-Math.PI / 2);
    this.rainRipples = new THREE.InstancedMesh(
      rippleGeo,
      new THREE.MeshBasicMaterial({ color: 0xeaf4ff, transparent: true, opacity: 0.56, depthWrite: false, side: THREE.DoubleSide }),
      120,
    );
    this.rainRipples.count = 0;
    this.rainRipples.visible = false;
    this.rainRipples.frustumCulled = false;
    this.rainRipples.renderOrder = 3;
    for (let i = 0; i < 120; i += 1) {
      this.ripplePool.push({ x: 0, y: -99, z: 0, age: Math.random() * 0.85, maxAge: 0.55 + Math.random() * 0.4, maxScale: 0.9 + Math.random() * 0.7 });
    }
    this.cornerCurbs = mesh(cornerGeometry(0.04, 0.96, 0.02, 0.1), lit);
    this.corners = mesh(cornerGeometry(0.11, 0.89, 0.1, 0.18), lit);
    this.cables = mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.45 }), 512);
    this.poles = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), lit, 512);
    this.pipeMesh = mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), 512);
    this.roofs = mesh(new THREE.ConeGeometry(0.5, 1, 4), lit);
    this.stones = mesh(new THREE.DodecahedronGeometry(0.55, 0), lit);
    this.stones.visible = false;
    const rockMat = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 }), "rock");
    for (const model of buildRockModels()) {
      const instances = new THREE.InstancedMesh(model.geometry, rockMat, 256);
      instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3);
      instances.count = 0;
      instances.frustumCulled = false;
      this.rockMeshes.set(model.key, instances);
      this.greenery.meshAdded(instances, model.key);
      this.rockSlots.set(model.key, 0);
      this.scene.add(instances);
    }
    this.lakes = mesh(plane, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.08, fog: false }));
    const litBuildings = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, metalness: 0.03 });
    litBuildings.onBeforeCompile = (shader) => {
      nightWindowCompile(shader);
      shader.uniforms.uNightWindows = this.windowNight;
      // 0.142: facades pick up the warm street light around them.
      glowCompile(shader, this.glow.uniforms, 0.22, 0.010);
    };
    seasonCaps(litBuildings, "cityline-windows-glow");
    this.buildingMat = litBuildings;
    for (const model of [...buildModels(), buildTourismModel(), buildParkingModel(), ...buildGreenModels()]) {
      const instances = new THREE.InstancedMesh(model.geometry, litBuildings, 700);
      instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(700 * 3), 3);
      instances.count = 0;
      instances.frustumCulled = false;
      this.models.set(model.key, instances);
      this.modelSlot.set(model.key, 0);
      this.shadowCasters.push(instances);
      this.scene.add(instances);
    }
    this.funpark = new FunparkLayer(litBuildings);
    this.shadowCasters.push(...this.funpark.meshes);
    this.scene.add(this.funpark.group, this.skateparks.group, this.piers.group, this.runEdit.group, this.powerLayer.group, this.coast.group);
    // Kenney / Quaternius packs: swap in when baked (procedural stays until then).
    void this.installExternalModels();
    void this.installFleet();
    void this.installRoadTiles();
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
    // Trees right in front of a close camera dissolve (screen-door dither, no sorting, no CPU cost).
    const treeFade = this.treeFade;
    const cityWind = this.cityWind;
    treeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTreeFade = treeFade;
      shader.uniforms.uCityWind = cityWind;
      Object.assign(shader.uniforms, this.wind.uniforms);
      // 0.137: gentle wind sway (crowns move, trunks stay), per-tree phase from its position.
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vFadeDepth;\nuniform float uCityWind;" + WIND_GLSL)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          {
            float h = max(transformed.y, 0.0);
            vec3 root = vec3(0.0);
            #ifdef USE_INSTANCING
              root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            #endif
            float ph = root.x * 0.13 + root.z * 0.09;
            float gust = 0.65 + 0.45 * sin(uCityWind * 0.42 + root.x * 0.035 - root.z * 0.025);
            float flutter = sin(uCityWind * 2.8 + ph * 2.1 + h * 1.4) * 0.012 * h;
            // Bent the way the wind blows, more where it is strong; the tree may be turned, the wind is not
            float blow = windOver(root.xz);
            float lean = (0.012 + 0.022 * blow + sin(uCityWind * (1.0 + blow * 0.5) + ph) * 0.026) * blow * h * h * gust;
            vec2 push = uWindDir * lean + vec2(-uWindDir.y, uWindDir.x) * cos(uCityWind * 1.18 + ph * 1.3) * 0.012 * h * h * gust;
            #ifdef USE_INSTANCING
              push = vec2(dot(push, normalize(instanceMatrix[0].xz)), dot(push, normalize(instanceMatrix[2].xz)));
            #endif
            transformed.xz += push + vec2(flutter, flutter * 0.7) * gust * (0.5 + blow);
          }`,
        )
        .replace("#include <project_vertex>", "#include <project_vertex>\nvFadeDepth = -mvPosition.z;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec2 uTreeFade;\nvarying float vFadeDepth;")
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          if (uTreeFade.y > 0.0) {
            float keep = clamp((vFadeDepth - uTreeFade.x) / (uTreeFade.y - uTreeFade.x), 0.0, 1.0);
            float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            if (keep < noise) discard;
          }`,
        );
      seasonCompile(shader, "tree");
    };
    treeMat.customProgramCacheKey = () => "tree-fade-wind-3";
    for (const model of buildTreeModels()) {
      const instances = new THREE.InstancedMesh(model.geometry, treeMat, 256);
      instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3);
      instances.count = 0;
      instances.frustumCulled = false;
      this.treeMeshes.set(model.key, instances);
      this.greenery.meshAdded(instances, model.key);
      this.treeSlots.set(model.key, 0);
      this.shadowCasters.push(instances);
      this.scene.add(instances);
    }
    this.avenues = new AvenueLayer(["tree2", "tree1", "tree0", "tree3", "tree7", "tree6"].map((key) => this.treeMeshes.get(key)!.geometry), treeMat);
    this.scene.add(this.avenues.group, this.dirtPaths.group, this.parkingGates.mesh, this.fences.group, this.gardens.group);
    this.natureLod = new NatureLod(this.scene);
    this.guestLod = new NatureLod(this.scene);
    for (const mesh of [...this.treeMeshes.values(), ...this.rockMeshes.values(), this.beachStones, this.wildBushes, this.wildFlowers]) this.natureLod.add(mesh);
    for (const [mesh, finer] of this.coast.plenty()) this.natureLod.add(mesh, finer);
    this.rebuildComposer();
    this.applyShadowFlags();
    this.idleMaterial = new THREE.SpriteMaterial({ map: personBadge(), transparent: true, depthWrite: false });
    this.jobMaterial = new THREE.SpriteMaterial({ map: jobBadge(), transparent: true, depthWrite: false });
    this.utilityMaterial = new THREE.SpriteMaterial({ map: utilityBadge(), transparent: true, depthWrite: false });
    this.powerOutMaterial = new THREE.SpriteMaterial({ map: powerOutBadge(), transparent: true, depthWrite: false, depthTest: false });
    this.waterOutMaterial = new THREE.SpriteMaterial({ map: waterOutBadge(), transparent: true, depthWrite: false, depthTest: false });
    this.scene.add(
      this.curbs,
      this.cornerCurbs,
      this.asphalt,
      this.corners,
      this.markings,
      this.pipeMesh,
      this.zones.mesh,
      this.power.mesh,
      this.water.mesh,
      this.dataOverlay.mesh,
      this.buildings,
      this.roofs,
      this.services,
      this.lakes,
      this.stones,
      this.poles,
      this.cables,
      this.preview,
      this.rangeArea.mesh,
      this.locks,
      this.people,
      this.towels,
      this.umbrellas,
      this.smileys,
      this.handUmbrellas,
      this.shoppingBags,
      this.dogs,
      this.bikes,
      ...this.cafes,
      this.talkBubbles,
      this.cargoBoats,
      this.fishBoats,
      this.ferryBoats,
      this.sailBoats,
      this.roadEndCaps,
      this.cranes,
      this.wheelRims,
      this.wakes,
      this.harborWakeRings,
      this.boatNavLights,
      this.tufts,
      this.beachStones,
      this.beachGrass,
      this.beachPilings,
      this.beachParasols,
      this.shoreReeds,
      this.waterLilies,
      this.shorePiers,
      this.rusticBridges,
      this.wildBushes,
      this.wildFlowers,
      this.wildFerns,
      this.headlights,
      this.carCones,
      this.lampPoles,
      ...this.otherLamps,
      this.streetLamps,
      this.nightGlows,
      this.lampPools,
      this.buildingOutlines,
      this.roofDetails,
      this.roofMasts,
      this.streetMarks,
      this.streetSigns,
      this.streetPostboxes,
      this.streetPlanters,
      this.streetHydrants,
      this.streetBins,
      this.streetShelters,
      this.homeLots,
      this.yardHedges,
      this.yardFences,
      this.yardFlowers,
      this.backyardPatios,
      this.backyardTables,
      this.backyardBeds,
      this.backyardTrees,
      this.backyardSheds,
      this.backyardGrills,
      this.upgradePools,
      this.upgradeSolars,
      this.upgradePavilions,
      this.upgradeGarages,
      this.upgradeGreenhouses,
      this.upgradeSitesP1,
      this.upgradeSitesP2,
      this.upgradeSitesP3,
      this.planes,
      this.planesGrounded,
      this.planeNavLights,
      this.rain,
      this.rainRipples,
    );

    const loop = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, 0.5),
      new THREE.Vector3(-0.5, 0, 0.5),
    ]);
    this.scene.add(this.farIsles.group, this.peerFigures.group, this.surfForecast.group, this.wallTags.group);
    this.hover = new THREE.LineLoop(loop, new THREE.LineBasicMaterial({ color: 0xf3e2b0 }));
    this.hover.scale.set(CELL_SIZE * 0.96, 1, CELL_SIZE * 0.96);
    this.hover.visible = false;
    this.scene.add(this.hover);
  }

  readonly surfForecast = new SurfForecast();
  /** Islands of other players on the horizon. */
  readonly farIsles = new FarIsles(nameSign);
  readonly peerFigures = new PeerFigures(nameSign, (cell) => this.skiResort.liftAt(cell));

  /** Players without a figure of their own right now (in the mine, in a vehicle …) stand on the map and wave. */
  setPeers(peers: { x: number; z: number; name?: string; doing?: string; look?: AvatarConfig }[]): void {
    while (this.peerMarks.length < peers.length) {
      const mark = new THREE.Group();
      this.scene.add(mark);
      this.peerMarks.push(mark);
    }
    this.peerMarks.forEach((mark, index) => {
      const peer = peers[index];
      if (!peer) {
        mark.visible = mark.userData.there = false;
        return;
      }
      mark.userData.there = true;
      mark.position.set(peer.x, this.shown ? Math.max(0, sampleLiveTerrainHeight(this.shown, peer.x, peer.z)) : 0, peer.z);
      const look = peer.look ?? defaultAvatarForSeed(peer.name ?? "");
      const key = avatarKey(look);
      if (mark.userData.look !== key) {
        mark.userData.look = key;
        const was = mark.getObjectByName("peer-person");
        if (was) {
          mark.remove(was);
          disposeObject3D(was);
        }
        const person = buildAvatarRig(look, { articulated: true });
        const arm = (person.userData as Record<string, THREE.Object3D | undefined>).rightArm;
        arm?.rotation.set(0, 0, 2.6);
        const stand = new THREE.Group();
        stand.name = "peer-person";
        stand.scale.setScalar(5.5);
        stand.add(person);
        mark.add(stand);
      }
      // 0.139: name sign with what they are doing, above their camera spot.
      const text = peer.name ? (peer.doing ? peer.name + " · " + peer.doing : peer.name) : "";
      if (mark.userData.label !== text) {
        mark.userData.label = text;
        const old = mark.getObjectByName("peer-label") as THREE.Sprite | undefined;
        if (old) {
          (old.material as THREE.SpriteMaterial).map?.dispose();
          old.material.dispose();
          mark.remove(old);
        }
        if (text) mark.add(peerLabel(text));
      }
    });
  }

  /** 0.139: "Schau hier!" marker from a teammate — a red pin that stays for a few seconds. */
  pingAt(x: number, z: number): void {
    const pin = peerPin(0xe2452b);
    pin.position.set(x, 0, z);
    pin.scale.setScalar(1.25);
    this.scene.add(pin);
    window.setTimeout(() => {
      this.scene.remove(pin);
      pin.traverse((child) => {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    }, 9000);
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(this.pixelRatio());
    this.composer?.setSize(width, height);
  }

  private readonly stillAt = new THREE.Vector3();
  private readonly stillTurn = new THREE.Quaternion();
  private readonly camTurn = new THREE.Quaternion();
  private stillSince = 0;
  private sharpStill = false;

  private pixelRatio(): number {
    return this.quality.pixelRatio * (this.sharpStill ? 1 : this.resolution.scale);
  }

  /** Fewer pixels while the graphics chip cannot keep up, more again when it can. */
  private adaptResolution(started: number): void {
    const interval = started - this.lastRenderAt;
    this.lastRenderAt = started;
    if (this.fixedResolution) return;
    // Nothing moves but the city itself: then the picture may take longer and is drawn with all its pixels
    if (this.camPos.distanceToSquared(this.stillAt) > 0.0004 || this.camTurn.angleTo(this.stillTurn) > 0.0006) {
      this.stillAt.copy(this.camPos);
      this.stillTurn.copy(this.camTurn);
      this.stillSince = started;
    }
    const sharp = started - this.stillSince > 1200;
    const turned = sharp !== this.sharpStill;
    this.sharpStill = sharp;
    if (!(turned && this.resolution.scale < 1) && (sharp || !this.resolution.frame(interval, this.lastUpdateMs + this.lastFrameMs))) return;
    const ratio = this.pixelRatio();
    this.renderer.setPixelRatio(ratio);
    this.composer?.setPixelRatio(ratio);
  }

  setQuality(preset: GfxPreset): void {
    this.quality = gfxProfile(preset, window.devicePixelRatio || 1);
    this.resolution.reset();
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    if (this.fx) this.fx.low = this.quality.level === "low";
    this.terrainDetail.value = this.quality.level === "low" ? 0 : 1;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.configureSunShadow();
    this.applyShadowFlags();
    this.rebuildComposer();
    // 0.181: clouds stay through golden hour & dusk (fade only in deep night) instead of vanishing at dusk.
    this.atmosphere.clouds.visible = this.quality.clouds && this.lastNightAmt < 0.8;
    this.atmosphere.stars.visible = this.quality.stars && this.nightLit;
    this.climateStamp = "";
  }

  gfxLevel(): GfxProfile {
    return this.quality;
  }

  setStorm(snapshot: StormSnapshot | null, damaged: readonly DamagedBuilding[] = [], workers: readonly StormRepairWorker[] = []): void {
    this.stormState = snapshot;
    this.stormDamaged = damaged;
    this.stormWorkers = workers;
  }

  triggerLightningFx(strike: LightningStrike): void {
    this.stormFx.triggerStrikeFx(strike);
  }

  setWeatherOverride(weather: SkyKind | null): void {
    this.weatherOverride = weather;
    this.climateStamp = "";
  }

  setDecorations(on: boolean): void {
    this.decorations = on;
  }

  /** Debug check: how far trees and stones float above (or sink into) the terrain under them. */
  groundError(): { trees: number; stones: number; count: number } {
    const city = this.shown;
    if (!city) return { trees: 0, stones: 0, count: 0 };
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const sv = new THREE.Vector3();
    let trees = 0;
    let stones = 0;
    let count = 0;
    const scan = (mesh: THREE.InstancedMesh, lift: (scaleY: number) => number): number => {
      let worst = 0;
      for (let slot = 0; slot < mesh.count; slot += 1) {
        mesh.getMatrixAt(slot, m);
        p.setFromMatrixPosition(m);
        const sy = sv.setFromMatrixScale(m).y;
        worst = Math.max(worst, Math.abs(p.y - lift(sy) - cityGroundY(city, p.x, p.z)));
        count += 1;
      }
      return worst;
    };
    for (const mesh of this.treeMeshes.values()) trees = Math.max(trees, scan(mesh, () => 0));
    for (const mesh of this.rockMeshes.values()) stones = Math.max(stones, scan(mesh, () => 0));
    return { trees, stones, count };
  }

  /** First-person walk: hides floating badges. */
  /** 0.183: Hit-test floating hot-air balloons in screen pixels. */
  pickBalloon(camera: THREE.Camera, clientX: number, clientY: number, isTouch: boolean): AmbientBalloonInfo | null {
    return this.ambient.pickBalloon(camera, this.renderer.domElement, clientX, clientY, isTouch);
  }

  /** 0.183: Hide the ambient balloon instance currently being ridden in first person. */
  setHiddenBalloon(index: number | null): void {
    this.ambient.setHiddenBalloon(index);
  }

  /** Jeden Schritt: Wo ist der Spieler am Boden? `wide` = halbe Breite; null = nicht auf der Straße. */
  setTraveller(at: { x: number; z: number; wide: number; foot: boolean } | null, dt = 0): void {
    const was = this.traveller;
    if (!at) {
      this.traveller = null;
      return;
    }
    const moved = was && dt > 0 ? { x: (at.x - was.x) / dt, z: (at.z - was.z) / dt } : { x: 0, z: 0 };
    // Ein Sprung an einen anderen Ort ist keine Fahrt.
    const jump = Math.hypot(moved.x, moved.z) > 45;
    this.traveller = { ...at, vx: jump ? 0 : moved.x, vz: jump ? 0 : moved.z };
  }

  /** The nearest moving car around a place. */
  carAt(x: number, z: number): { x: number; z: number } | null {
    let best: Walker | null = null;
    let near = 9;
    for (const car of this.carNear.near(x, z)) {
      const d = (car.x - x) ** 2 + (car.z - z) ** 2;
      if (d < near) [near, best] = [d, car];
    }
    return best;
  }

  setWalking(on: boolean): void {
    this.walking = on;
    if (!on) this.traveller = null;
    // Overhead cables, pipes and their poles are map overlays: at eye height they become black bars across the view.
    this.cables.visible = !on;
    this.pipeMesh.visible = !on;
    this.poles.visible = !on;
    this.smileys.visible = !on;
  }

  /** 0.138.1: a freshly loaded city builds itself up in a wave from the centre (~1 s, instanced scale only). */
  introWave(city: CityState): void {
    const now = performance.now();
    const cx = city.width / 2;
    const cy = city.height / 2;
    const cells: [number, number][] = [];
    let far = 1;
    const count = city.width * city.height;
    for (let index = 0; index < count; index += 1) {
      if (city.levels[index] <= 0 && city.services[index] === ServiceKind.None) continue;
      const { x, y } = cellCoords(city, index);
      const d = Math.hypot(x - cx, y - cy);
      far = Math.max(far, d);
      cells.push([index, d]);
    }
    for (const [index, d] of cells) this.births.set(index, now + 120 + (d / far) * 620);
  }

  /** Goods lie ready for pickup: a little sign pops up over the building. */
  goodsReady(cell: number, amount: number): void {
    const city = this.shown;
    if (!city) return;
    this.goods.ready(cell, amount, () => {
      const w = cellToWorld(city, cell % city.width, Math.floor(cell / city.width));
      return { x: w.x, y: cityGroundY(city, w.x, w.z) + 7.5, z: w.z };
    });
  }

  /** New staff flies from home into the workplace. `done` always comes, also when it is cut short. */
  flyStaff(homes: readonly number[], workplace: number, quick: boolean, done: () => void): void {
    const city = this.shown;
    if (!city || homes.length === 0) {
      done();
      return;
    }
    const at = (cell: number, up: number): THREE.Vector3 => {
      const w = cellToWorld(city, cell % city.width, Math.floor(cell / city.width));
      return new THREE.Vector3(w.x, cityGroundY(city, w.x, w.z) + up, w.z);
    };
    this.hires.start(homes.map((home) => at(home, 5)), at(workplace, 2.2), quick, (x, y, z) => this.buildFx.spawnBuild(x, y - 2, z, 3.2), done);
  }

  get staffFlying(): boolean { return this.hires.busy; }

  landStaff(): void { this.hires.stop(); }

  /** Fresh builds pop in for a short beat with tactile ground dust & ring feedback. */
  noteBuilt(cells: readonly number[]): void {
    const now = performance.now();
    const city = this.shown;
    const step = cells.length > 14 ? Math.ceil(cells.length / 14) : 1;
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i]!;
      this.births.set(cell, now);
      if (city && i % step === 0) {
        const { x, y } = cellCoords(city, cell);
        const w = cellToWorld(city, x, y);
        this.buildFx.spawnBuild(w.x, cityGroundY(city, w.x, w.z), w.z);
      }
    }
  }

  /** Where nothing stood a moment ago a building goes up in a scaffold, whoever built it. Many at once just pop in. */
  private noteRising(city: CityState, before: { levels: ArrayLike<number>; services: ArrayLike<number> }, cells: Iterable<number>): void {
    for (const cell of this.rising.keys()) if (city.levels[cell] === 0 && city.services[cell] === ServiceKind.None) this.rising.delete(cell);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fresh: number[] = [];
    for (const cell of cells) {
      if (before.levels[cell] !== 0 || before.services[cell] !== ServiceKind.None) continue;
      if (city.levels[cell] === 0 && (city.services[cell] === ServiceKind.None || city.services[cell] === ServiceKind.Lamp || isDeco(city.services[cell]!))) continue;
      fresh.push(cell);
      if (fresh.length + this.rising.size > SITES_MAX) return;
    }
    const now = performance.now();
    for (const cell of fresh) {
      this.births.set(cell, now);
      this.rising.set(cell, { at: now, floor: 0 });
    }
  }

  /** Demolished cells emit a crisp rubble dust cloud. */
  noteDemolished(cells: readonly number[]): void {
    const city = this.shown;
    if (!city) return;
    const step = cells.length > 12 ? Math.ceil(cells.length / 12) : 1;
    for (let i = 0; i < cells.length; i += step) {
      const cell = cells[i]!;
      const { x, y } = cellCoords(city, cell);
      const w = cellToWorld(city, x, y);
      this.buildFx.spawnDemolish(w.x, cityGroundY(city, w.x, w.z), w.z);
    }
  }

  sync(city: CityState, overlays: Overlays): void {
    this.shadowAt.dirty = true;
    this.buildingAnim.setFlag(city.progress?.flag ?? "");
    this.wallTags.sync(city.progress?.tags);
    withStillTerrain(city, () => this.syncAll(city, overlays));
    this.laterCity = city;
  }

  /** What a click does not need in the same frame: one job per frame, the newest of its kind. */
  private readonly later = new Map<string, () => void>();
  private laterCity: CityState | null = null;

  private soon(kind: string, job: () => void): void {
    if (this.laterCity !== this.shown) job(); // the first picture is complete at once
    else this.later.set(kind, job);
  }

  private doLater(): void {
    const city = this.shown;
    for (const [kind, job] of this.later) {
      this.later.delete(kind);
      if (city && this.laterCity === city) withStillTerrain(city, job);
      return;
    }
  }

  private pisteStrips: PisteStrip[] = [];

  private syncAll(city: CityState, overlays: Overlays): void {
    if (this.laterCity !== city) this.later.clear();
    this.shown = city;
    this.terrainChunks.setContourOverlay(!!overlays.contour, snowLineOf(city.gen));
    this.showPower = overlays.power;
    this.showWind = !!overlays.wind;
    this.showTraffic = !!overlays.traffic;
    const revChanged = city.revision !== this.syncRev;
    if (revChanged) {
      this.syncRev = city.revision;
      this.traffic = computeTraffic(city).load;
      this.population = populationOf(city);
      if (this.roadsChanged(city)) this.rebuildGraph(city);
      this.soon("guests", () => {
        this.beachCrowd = beachVisitors(city, this.quality.level === "low" ? 10 : this.quality.level === "medium" ? 22 : 36);
        this.tourists = tradeTourists(city, this.quality.level === "low" ? 4 : this.quality.level === "medium" ? 8 : 12);
      });
    }
    this.syncCars(city);
    this.trucks.sync(city);
    this.constructionVans.sync(city);
    this.wildlife.sync(city);
    this.syncParking(city);
    this.syncPedestrians(city);
    const built = `${this.greenery.version}:${this.graphVersion}:${this.roadTilesReady}`;
    this.streetCrowd.plan(city, built);
    this.paintCafes(built);
    this.greens.sync(city, built);
    this.houses = built;
    this.avenues.sync(city, built);
    this.dirtPaths.sync(city, built);
    this.seasonDecor.sync(city, viewSeason(city.tick).id, built);
    this.syncFlights(city);
    this.syncNoticeBoard(city);
    this.rebuildGround(city);
    this.fences.sync(city, `${built}:${this.groundStamp}`);
    this.gardens.sync(city, this.groundStamp);
    this.syncBoats(city);
    const stamp = this.staticSignature(city, overlays);
    this.syncAmbient(city, stamp);
    // Cars and people are painted by update() in every frame
    if (stamp === this.staticStamp) {
      this.paintPlanes();
      this.paintBoats();
      return;
    }
    this.staticStamp = stamp;
    this.powerLayer.place(city);
    const growing = this.birthSlots;
    const wheels = this.wheelCells;
    this.birthSlots = [];
    this.wheelCells = [];

    let curbs = 0;
    let roads = 0;
    let bends = 0;
    let marks = 0;
    let homes = 0;
    let roofs = 0;
    let plants = 0;
    let cables = 0;
    let poles = 0;
    let pipes = 0;
    let lakes = 0;
    let tufts = 0;
    let roadEndCaps = 0;
    let beachStoneCount = 0;
    let beachGrassCount = 0;
    let beachPilingCount = 0;
    let beachParasolCount = 0;
    let shoreReedCount = 0;
    let shorePierCount = 0;
    let rusticBridgeCount = 0;
    let wildBushCount = 0;
    let wildFlowerCount = 0;
    let wildFernCount = 0;

    // 0.208: Suppress summer wildflowers, ferns, tall grass tufts & leafy bushes on snowy mountain slopes and ski pistes.
    const snowLineY = snowLineOf(city.gen);
    const pisteSegments: PisteStrip[] = [];
    for (const i of filledCells(city.services)) {
      const sk = city.services[i]!;
      if (sk === ServiceKind.SkiLift) {
        const route = computeSkiRunRoute(city, i);
        for (const seg of liftLineSegments(route)) {
          pisteSegments.push({ x0: seg.x0, z0: seg.z0, x1: seg.x1, z1: seg.z1, rSq: 14 * 14 });
        }
        for (const { path: { x, z } } of liftRuns(city, i)) {
          for (let a = 0; a < x.length - 1; a += 8) {
            const b = Math.min(x.length - 1, a + 8);
            pisteSegments.push({ x0: x[a]!, z0: z[a]!, x1: x[b]!, z1: z[b]!, rSq: 14 * 14 });
          }
        }
      } else if (isSkiService(sk)) {
        const p = cellToWorld(city, i % city.width, Math.floor(i / city.width));
        pisteSegments.push({ x0: p.x, z0: p.z, x1: p.x, z1: p.z, rSq: 13 * 13 });
      }
    }
    const sprays = activeSnowCannonSprays(city);
    const isWinterCleanSpot = (wx: number, wz: number, hVal: number): boolean => {
      if (hVal >= snowLineY - 0.35) return true;
      if (localSnowDepthAt(city, wx, wz, hVal, sprays) >= 18) return true;
      for (let pi = 0; pi < pisteSegments.length; pi += 1) {
        const seg = pisteSegments[pi]!;
        const dx = seg.x1 - seg.x0;
        const dz = seg.z1 - seg.z0;
        const lenSq = dx * dx + dz * dz;
        let t = 0;
        if (lenSq > 0.001) {
          t = Math.max(0, Math.min(1, ((wx - seg.x0) * dx + (wz - seg.z0) * dz) / lenSq));
        }
        const px = seg.x0 + dx * t;
        const pz = seg.z0 + dz * t;
        const ddx = wx - px;
        const ddz = wz - pz;
        if (ddx * ddx + ddz * ddz <= seg.rSq) return true;
      }
      return false;
    };
    let waterLilyCount = 0;
    const pierCells = new Set<number>();
    const ocean = oceanMask(city);
    let roofDetailCount = 0;
    let roofMastCount = 0;
    let streetMarkCount = 0;
    let streetSignCount = 0;
    let streetPostboxCount = 0;
    let streetPlanterCount = 0;
    let streetHydrantCount = 0;
    let streetBinCount = 0;
    let streetShelterCount = 0;
    const yardCounts = { lots: 0, hedges: 0, fences: 0, flowers: 0, patios: 0, tables: 0, beds: 0, trees: 0, sheds: 0, grills: 0, pools: 0, solars: 0, pavilions: 0, garages: 0, greenhouses: 0, sitesP1: 0, sitesP2: 0, sitesP3: 0 };
    const count = city.width * city.height;

    const greenCaps = this.quality.level === "low" ? { tufts: 420, bushes: 240, flowers: 180, ferns: 160 }
      : this.quality.level === "medium" ? { tufts: 1600, bushes: 800, flowers: 650, ferns: 700 }
      : { tufts: 1600, bushes: 1400, flowers: 1200, ferns: 1200 };
    const alsoChanged = [...this.cellsThatLookNew(city), ...cellsAtChangedStrips(city, this.pisteStrips, pisteSegments)];
    this.pisteStrips = pisteSegments;
    this.greenery.refresh(city, `${this.islandStamp}:${this.quality.level}:${Math.round(citySnowDepth(city) / 20)}:${activeSnowCannonSignature(city)}`, alsoChanged);

    this.paintOverlays(city, overlays);
    const paintMode = `${this.quality.level}:${this.nightLit ? 1 : 0}:${this.decorations ? 1 : 0}`;
    const { chunksX, chunksY } = chunkGridSize(city);
    const totalChunks = chunksX * chunksY;
    let dirty: number[] | "all" =
      paintMode !== this.staticPaintMode || this.greenery.wiped || this.staticCellOps.length !== count
        ? "all"
        : dirtyViewChunks(city, this.staticLayers, 2, alsoChanged);
    // Places of removed road pieces stay empty until the next full paint: do that before they run out
    if (dirty !== "all") for (const tile of this.roadTiles.values()) if (tile.count + dirty.length * 256 > tile.instanceMatrix.count) dirty = "all";
    this.staticPaintMode = paintMode;
    if (dirty !== "all" && dirty.length === 0 && this.staticHaveSlots) {
      // The city only moved on by one step and no place looks different: nothing to paint
      this.birthSlots = growing;
      this.wheelCells = wheels;
      this.lastPaintedCells = 0;
      this.lastDirtyChunks = 0;
      this.placeAllBadges(city, overlays);
      this.backyardLife.setSpots(this.backyardSpots);
      this.farmWorkers.setSpots(this.farmSpots);
      this.paintPlanes();
      this.paintBoats();
      return;
    }
    this.skipStatic = new Uint8Array(count);
    this.lastPaintedCells = 0;
    this.staticPartial = false;
    this.staticTouched.clear();
    if (dirty !== "all" && dirty.length <= Math.max(4, totalChunks * 0.25) && this.staticCellOps.length === count) {
      this.lastDirtyChunks = dirty.length;
      this.staticPartial = this.staticHaveSlots;
      if (this.staticPartial) {
        this.farmSpots = [];
        this.backyardSpots = [];
        this.wheelCells = [];
        const dirtySet = new Set(dirty);
        const standing = this.outlinePlacements.filter((p) => !cellInDirtyChunks(p.cell, city.width, dirtySet, chunksX));
        this.outlinePlacements.length = 0;
        for (const p of standing) this.outlinePlacements.push(p);
        for (let i = 0; i < count; i += 1) {
          if (cellInDirtyChunks(i, city.width, dirtySet, chunksX)) continue;
          const extra = this.staticCellExtra[i];
          if (!extra) continue;
          this.farmSpots.push(...extra.farm);
          this.backyardSpots.push(...extra.yard);
          this.wheelCells.push(...extra.wheel);
        }
      } else {
        const set = new Set(dirty);
        for (let i = 0; i < count; i += 1) {
          if (!cellInDirtyChunks(i, city.width, set, chunksX)) this.skipStatic[i] = 1;
        }
        this.backyardSpots = [];
        this.farmSpots = [];
        this.outlinePlacements.length = 0;
        for (const key of this.modelSlot.keys()) this.modelSlot.set(key, 0);
        for (const key of this.treeSlots.keys()) this.treeSlots.set(key, 0);
        for (const key of this.rockSlots.keys()) this.rockSlots.set(key, 0);
        for (const key of this.roadTileSlots.keys()) this.roadTileSlots.set(key, 0);
      }
    } else {
      this.lastDirtyChunks = totalChunks;
      this.staticHaveSlots = false;
      this.staticCellOps = Array.from({ length: count }, () => []);
      this.staticCellExtra = Array.from({ length: count }, () => ({ farm: [], yard: [], wheel: [] }));
      this.backyardSpots = [];
      this.farmSpots = [];
      this.outlinePlacements.length = 0;
      for (const key of this.modelSlot.keys()) this.modelSlot.set(key, 0);
      for (const key of this.treeSlots.keys()) this.treeSlots.set(key, 0);
      for (const key of this.rockSlots.keys()) this.rockSlots.set(key, 0);
      for (const key of this.roadTileSlots.keys()) this.roadTileSlots.set(key, 0);
    }
    const before = this.staticLayers;
    this.staticLayers = copyStaticLayers(city);
    if (this.staticPartial && before && dirty !== "all") this.noteRising(city, { levels: before[2]!, services: before[4]! }, viewChunkCells(city.width, city.height, dirty, chunksX));

    const paintCells = this.staticPartial && dirty !== "all" ? viewChunkCells(city.width, city.height, dirty, chunksX) : null;
    // What is still growing elsewhere keeps growing
    if (paintCells && growing.length > 0) {
      const anew = new Set<number>(paintCells);
      for (const slot of growing) if (!anew.has(slot.cell)) this.birthSlots.push(slot);
    }
    const paintCount = paintCells ? paintCells.length : count;
    for (let n = 0; n < paintCount; n += 1) {
      const index = paintCells ? paintCells[n]! : n;
      if (!this.staticPartial && this.replayStaticCell(index, (mesh) => {
        if (mesh === this.tufts) return tufts++;
        if (mesh === this.wildBushes) return wildBushCount++;
        if (mesh === this.wildFlowers) return wildFlowerCount++;
        if (mesh === this.wildFerns) return wildFernCount++;
        if (mesh === this.rusticBridges) return rusticBridgeCount++;
        if (mesh === this.waterLilies) return waterLilyCount++;
        if (mesh === this.streetMarks) return streetMarkCount++;
        if (mesh === this.streetPlanters) return streetPlanterCount++;
        if (mesh === this.streetSigns) return streetSignCount++;
        if (mesh === this.streetPostboxes) return streetPostboxCount++;
        if (mesh === this.streetHydrants) return streetHydrantCount++;
        if (mesh === this.streetBins) return streetBinCount++;
        if (mesh === this.streetShelters) return streetShelterCount++;
        if (mesh === this.beachGrass) return beachGrassCount++;
        if (mesh === this.beachStones) return beachStoneCount++;
        if (mesh === this.beachPilings) return beachPilingCount++;
        if (mesh === this.beachParasols) return beachParasolCount++;
        if (mesh === this.shoreReeds) return shoreReedCount++;
        if (mesh === this.shorePiers) return shorePierCount++;
        if (mesh === this.curbs) return curbs++;
        if (mesh === this.asphalt) return roads++;
        if (mesh === this.cornerCurbs) return bends;
        if (mesh === this.corners) return bends++;
        if (mesh === this.markings) return marks++;
        if (mesh === this.poles) return poles++;
        if (mesh === this.cables) return cables++;
        if (mesh === this.pipeMesh) return pipes++;
        if (mesh === this.lakes) return lakes++;
        if (mesh === this.roadEndCaps) return roadEndCaps++;
        if (mesh === this.buildings) return homes++;
        if (mesh === this.roofs) return roofs++;
        if (mesh === this.services) return plants++;
        if (mesh === this.roofDetails) return roofDetailCount++;
        if (mesh === this.roofMasts) return roofMastCount++;
        if (mesh === this.homeLots) return yardCounts.lots++;
        if (mesh === this.yardHedges) return yardCounts.hedges++;
        if (mesh === this.yardFences) return yardCounts.fences++;
        if (mesh === this.yardFlowers) return yardCounts.flowers++;
        if (mesh === this.backyardPatios) return yardCounts.patios++;
        if (mesh === this.backyardTables) return yardCounts.tables++;
        if (mesh === this.backyardBeds) return yardCounts.beds++;
        if (mesh === this.backyardTrees) return yardCounts.trees++;
        if (mesh === this.backyardSheds) return yardCounts.sheds++;
        if (mesh === this.backyardGrills) return yardCounts.grills++;
        if (mesh === this.upgradePools) return yardCounts.pools++;
        if (mesh === this.upgradeSolars) return yardCounts.solars++;
        if (mesh === this.upgradePavilions) return yardCounts.pavilions++;
        if (mesh === this.upgradeGarages) return yardCounts.garages++;
        if (mesh === this.upgradeGreenhouses) return yardCounts.greenhouses++;
        if (mesh === this.upgradeSitesP1) return yardCounts.sitesP1++;
        if (mesh === this.upgradeSitesP2) return yardCounts.sitesP2++;
        if (mesh === this.upgradeSitesP3) return yardCounts.sitesP3++;
        return this.takeMappedSlot(mesh);
      })) continue;
      this.beginStaticCell(index);
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      if (isWater(city, index) && !isBridge(city, index)) {
        const rustic = hasRusticBridgeAt(city, index);
        if (rustic && rustic.isPrimary && rusticBridgeCount < 64) {
          const cx = rustic.horizontal && rustic.span === 2 ? world.x + CELL_SIZE * 0.5 : world.x;
          const cz = !rustic.horizontal && rustic.span === 2 ? world.z + CELL_SIZE * 0.5 : world.z;
          const bridgeY = BOAT_SEA_Y + 0.52;
          const yaw = rustic.horizontal ? Math.PI * 0.5 : 0;
          this.put(this.rusticBridges, rusticBridgeCount, cx, bridgeY, cz, 1, 1, rustic.span === 2 ? 1.98 : 1.04, yaw, 0xffffff);
          rusticBridgeCount += 1;
        } else if (
          !rustic &&
          ocean[index] === 0 &&
          this.quality.level !== "low" &&
          waterLilyCount < 360 &&
          !isRoad(city, index) &&
          city.services[index] === ServiceKind.None &&
          shorePierOverWater(city, index) === null
        ) {
          // 0.180: Sheltered inland lake & stream lily pads near banks (never on ocean/bridges/piers).
          const biomeW = city.gen?.biome ?? "temperate";
          const seedW = city.gen?.seed ?? 1;
          let nearBank = false;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nx = x + dx;
            const ny = y + dy;
            if (inBounds(city, nx, ny) && !isWater(city, cellIndex(city, nx, ny))) {
              nearBank = true;
              break;
            }
          }
          const lilyChance = biomeW === "tropical" ? 42 : biomeW === "temperate" ? 30 : biomeW === "archipelago" ? 26 : biomeW === "alpine" ? 12 : 16;
          if (nearBank && vegetationRoll(x + 71, y + 43, seedW) < lilyChance) {
            const hl = scatter(x * 23 + 5, y * 31 + 11);
            const lCount = (hl & 1) === 0 ? 1 : 2;
            for (let li = 0; li < lCount && waterLilyCount < 360; li += 1) {
              const hli = scatter(x * 17 + li * 19, y * 29 + li * 13);
              const lx = world.x + ((hli % 9) - 4) * 0.72;
              const lz = world.z + (((hli >>> 4) % 9) - 4) * 0.72;
              const lsc = 0.85 + ((hli >>> 8) % 4) * 0.22;
              const lilyTint =
                biomeW === "tropical" ? (hli % 3 === 0 ? 0xd8ffb8 : 0xffffff)
                : biomeW === "alpine" ? 0xd8eedc
                : (hli % 4 === 0 ? 0xe8f8c8 : 0xffffff);
              this.put(this.waterLilies, waterLilyCount, lx, BOAT_SEA_Y + 0.018, lz, lsc, lsc, lsc, (hli % 12) * 0.52, lilyTint);
              waterLilyCount += 1;
            }
          }
        }
      }
      if (isRoad(city, index) && isBridge(city, index)) {
        if (this.roadTilesReady) {
          const bLaid = this.layKenneyBridge(city, x, y, world.x, world.z, curbs, poles, cables);
          curbs = bLaid.curbs;
          poles = bLaid.poles;
          cables = bLaid.cables;
        } else {
          const laid = this.layBridge(city, x, y, world.x, world.z, curbs, roads, poles, cables);
          curbs = laid.curbs;
          roads = laid.roads;
          poles = laid.poles;
          cables = laid.cables;
        }
      } else if (isDirt(city, index)) {
        // Drawn by the layer of the paths
      } else if (this.roadTilesReady && isPlaza(city, index)) {
        // Concrete, drawn by the layer of the avenues
      } else if (isRoad(city, index)) {
        const mask = city.roads[index] & 0b1111;
        const bend = CORNER_ROT[mask];
        const asphalt = this.asphaltColor(this.traffic[index] ?? 0);
        const gy = this.heightOf(index);
        if (this.roadTilesReady) {
          // Follows the terrain triangles through the four shared grid corners: no step at seams on slopes.
          const rCorners = roadCellCorners(city, x, y);
          const bits = (mask & 1 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 4 ? 1 : 0) + (mask & 8 ? 1 : 0);
          // Streets side by side grow together to one square without kerbs and crossings in between
          const open = bits >= 2 ? openQuarters(city, x, y) : 0;
          const onSquare = (bit: number): boolean => (open & (bit | (bit === 1 ? 8 : bit >> 1))) !== 0;
          if (bits === 0 && (growInstances(this.roadEndCaps, roadEndCaps), roadEndCaps < this.roadEndCaps.instanceMatrix.count)) {
            // Isolated single road cell: clean rounded roundabout / cul-de-sac disc instead of a cut-off stub.
            const cy = roadSurfaceAt(rCorners, 0, 0) - 0.14;
            this.put(this.roadEndCaps, roadEndCaps, world.x, cy, world.z, 1, 1, 1, 0, 0xffffff);
            roadEndCaps += 1;
            if ((growInstances(this.curbs, curbs), curbs < this.curbs.instanceMatrix.count)) {
              this.put(this.curbs, curbs, world.x, cy + 0.02, world.z, 0.001, 0.001, 0.001, 0, 0xd4cec2);
            }
          } else {
            const choice = (open ? choosePlaza(mask, open) : null) ?? chooseRoadTile(mask);
            const deform = roadTileDeform(rCorners, choice.quarterTurns, gy + ROAD_SURFACE);
            this.putRoadTile(choice, world.x, gy + ROAD_TILE_LIFT, world.z, deform);

          }
          if ((mask === 0b0101 || mask === 0b1010) && (x + y) % 4 === 0) {
            const east = mask === 0b1010;
            const px = east ? 0 : 3.4;
            const pz = east ? 3.4 : 0;
            // Pole foot follows the deformed road surface (asphalt − 0.17 ≈ tile bottom).
            const poleBase = roadSurfaceAt(rCorners, px, pz) - ROAD_SURFACE;
            this.put(this.poles, poles, world.x + px, poleBase + 1.1, world.z + pz, 0.28, 2.2, 0.28, 0, 0xded3b4);
            poles += 1;
          }
          // 0.142 + 0.159: Crisp Z-fighting-free crosswalks at 3-way & 4-way junctions + Parkschild street furniture.
          let hasRes = false;
          let hasCom = false;
          for (const [nx, ny] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]) {
            if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
            const ni = ny * city.width + nx;
            if (city.levels[ni] <= 0) continue;
            if (city.zones[ni] === Zone.Residential) hasRes = true;
            else if (city.zones[ni] === Zone.Commercial) hasCom = true;
          }
          const lively = hasRes || hasCom;
          if (bits >= 3) {
            const arms: Array<{ bit: number; dx: number; dz: number; alongZ: boolean }> = [
              { bit: 1, dx: 0, dz: -3.48, alongZ: true },
              { bit: 2, dx: 3.48, dz: 0, alongZ: false },
              { bit: 4, dx: 0, dz: 3.48, alongZ: true },
              { bit: 8, dx: -3.48, dz: 0, alongZ: false },
            ];
            for (const arm of arms) {
              if ((mask & arm.bit) === 0 || onSquare(arm.bit) || streetMarkCount + 4 >= 2400) continue;
              for (const offset of [-1.5, -0.5, 0.5, 1.5]) {
                const lx = arm.alongZ ? offset : arm.dx;
                const lz = arm.alongZ ? arm.dz : offset;
                const sy = roadSurfaceAt(rCorners, lx, lz) + 0.036;
                this.put(
                  this.streetMarks,
                  streetMarkCount,
                  world.x + lx,
                  sy,
                  world.z + lz,
                  arm.alongZ ? 0.48 : 1.15,
                  0.024,
                  arm.alongZ ? 1.15 : 0.48,
                  0,
                  0xf3ede0,
                );
                streetMarkCount += 1;
              }
            }
            if (bits === 4 && open === 0 && streetMarkCount + 4 < 2400) {
              // Subtle ochre-yellow intersection box at 4-way crossroads.
              const boxHalf = 1.45;
              const bars: Array<[number, number, number, number]> = [
                [0, -boxHalf, 3.0, 0.16],
                [0, boxHalf, 3.0, 0.16],
                [-boxHalf, 0, 0.16, 3.0],
                [boxHalf, 0, 0.16, 3.0],
              ];
              for (const [bx, bz, sx, sz] of bars) {
                const sy = roadSurfaceAt(rCorners, bx, bz) + 0.038;
                this.put(this.streetMarks, streetMarkCount, world.x + bx, sy, world.z + bz, sx, 0.024, sz, 0, 0xe5b842);
                streetMarkCount += 1;
              }
            }
            // Corner street furniture strictly on outer sidewalk corners (±4.22) in lively districts.
            if (lively && open === 0) {
              const h = scatter(x, y);
              const corners: Array<[number, number, number]> = [
                [-4.22, -4.22, Math.PI * 0.25],
                [4.22, -4.22, -Math.PI * 0.25],
                [4.22, 4.22, -Math.PI * 0.75],
                [-4.22, 4.22, Math.PI * 0.75],
              ];
              const c0 = corners[h % 4]!;
              const c1 = corners[(h + 2) % 4]!;
              if (streetPlanterCount < 320) {
                const sy = roadSurfaceAt(rCorners, c0[0], c0[1]) + 0.04;
                this.put(this.streetPlanters, streetPlanterCount, world.x + c0[0], sy, world.z + c0[1], 1, 1, 1, c0[2], 0xffffff);
                streetPlanterCount += 1;
              }
              if ((hasCom || (h & 3) === 0) && streetSignCount < 180) {
                const sy = roadSurfaceAt(rCorners, c1[0], c1[1]) + 0.04;
                this.put(this.streetSigns, streetSignCount, world.x + c1[0], sy, world.z + c1[1], 1, 1, 1, c1[2], 0xffffff);
                streetSignCount += 1;
              }
            }
          } else if (mask === 0b0101 || mask === 0b1010) {
            const east = mask === 0b1010;
            const h = scatter(x, y);
            // Keep clear of streetlights (placed on +3.4 when (x+y)%4===0) and utility poles.
            const hasLamp = (x + y) % 4 === 0;
            const side = hasLamp ? -1 : (((x + y) & 1) === 0 ? 1 : -1);
            const along = (isLine(city, index) || isPipe(city, index)) ? (h % 2 === 0 ? -2.1 : 2.1) : ((h % 3) - 1) * 1.4;
            const lx = east ? along : side * 4.26;
            const lz = east ? side * 4.26 : along;
            const sy = roadSurfaceAt(rCorners, lx, lz) + 0.04;
            const yaw = east ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
            if (lively && (x * 5 + y * 7) % 4 === 0 && streetPostboxCount < 180) {
              this.put(this.streetPostboxes, streetPostboxCount, world.x + lx, sy, world.z + lz, 1, 1, 1, yaw, 0xffffff);
              streetPostboxCount += 1;
            } else if (hasCom && (x * 3 + y * 5) % 5 === 0 && streetSignCount < 180) {
              this.put(this.streetSigns, streetSignCount, world.x + lx, sy, world.z + lz, 1, 1, 1, yaw, 0xffffff);
              streetSignCount += 1;
            } else if ((x * 3 + y * 5) % 5 === 0 && streetPlanterCount < 320) {
              this.put(this.streetPlanters, streetPlanterCount, world.x + lx, sy, world.z + lz, 1, 1, 1, yaw, 0xffffff);
              streetPlanterCount += 1;
            }
            // 0.182: Lively street edges — hydrants, litter bins & small glazed bus shelters on the opposite sidewalk.
            if (lively && this.quality.level !== "low") {
              const oSide = -side;
              const oAlong = -along * 0.6 + 0.4;
              const ox = east ? oAlong : oSide * 4.3;
              const oz = east ? oSide * 4.3 : oAlong;
              const oy = roadSurfaceAt(rCorners, ox, oz) + 0.04;
              const oYaw = east ? (oSide > 0 ? Math.PI : 0) : (oSide > 0 ? -Math.PI / 2 : Math.PI / 2);
              const pick = (x * 7 + y * 11) % 9;
              if (hasCom && pick === 0 && streetShelterCount < 90) {
                this.put(this.streetShelters, streetShelterCount, world.x + ox, oy, world.z + oz, 1, 1, 1, oYaw, 0xffffff);
                streetShelterCount += 1;
              } else if (pick === 3 && streetHydrantCount < 160) {
                this.put(this.streetHydrants, streetHydrantCount, world.x + ox, oy, world.z + oz, 1, 1, 1, oYaw, 0xffffff);
                streetHydrantCount += 1;
              } else if (pick === 6 && streetBinCount < 160) {
                this.put(this.streetBins, streetBinCount, world.x + ox, oy, world.z + oz, 1, 1, 1, oYaw, 0xffffff);
                streetBinCount += 1;
              }
            }
          }
          // 0.182: Dashed centre line on straight street sections (kept clear of junction crosswalks).
          if ((mask === 0b0101 || mask === 0b1010) && streetMarkCount + 3 < 6000) {
            const eastWest = mask === 0b1010;
            for (const d of [-3.1, 0, 3.1]) {
              const mx = eastWest ? d : 0;
              const mz = eastWest ? 0 : d;
              const my = roadSurfaceAt(rCorners, mx, mz) + 0.036;
              this.put(this.streetMarks, streetMarkCount, world.x + mx, my, world.z + mz, eastWest ? 1.7 : 0.2, 0.024, eastWest ? 0.2 : 1.7, 0, 0xf1ead8);
              streetMarkCount += 1;
            }
          }
          // 0.182: White stop lines on the approach lane just before each zebra crossing.
          if (bits >= 3) {
            const stopArms: Array<{ bit: number; dx: number; dz: number }> = [
              { bit: 1, dx: 0, dz: -1 },
              { bit: 2, dx: 1, dz: 0 },
              { bit: 4, dx: 0, dz: 1 },
              { bit: 8, dx: -1, dz: 0 },
            ];
            for (const arm of stopArms) {
              if ((mask & arm.bit) === 0 || onSquare(arm.bit) || streetMarkCount >= 6000) continue;
              // Right-hand traffic: the approaching lane is the right half when looking outward along the arm.
              const outX = arm.dx;
              const outZ = arm.dz;
              const rightX = -outZ;
              const rightZ = outX;
              const sx = outX * 4.42 + rightX * 1.45;
              const sz = outZ * 4.42 + rightZ * 1.45;
              const syStop = roadSurfaceAt(rCorners, sx, sz) + 0.036;
              const alongZ = arm.dx === 0;
              this.put(this.streetMarks, streetMarkCount, world.x + sx, syStop, world.z + sz, alongZ ? 2.7 : 0.26, 0.024, alongZ ? 0.26 : 2.7, 0, 0xf7f2e6);
              streetMarkCount += 1;
            }
          }
        } else if (bend === undefined) {
          const laid = this.layRoad(world.x, world.z, mask, asphalt, curbs, roads, gy);
          curbs = laid.curbs;
          roads = laid.roads;
          if (mask === 0b0101 || mask === 0b1010) {
            const east = mask === 0b1010;
            this.put(this.markings, marks, world.x, gy + 0.18, world.z, east ? CELL_SIZE * 0.55 : CELL_SIZE * 0.08, 0.04, east ? CELL_SIZE * 0.08 : CELL_SIZE * 0.55, 0, 0xffffff);
            marks += 1;
            if ((x + y) % 4 === 0) {
              this.put(this.poles, poles, world.x + (east ? 0 : 3.4), gy + 1.1, world.z + (east ? 3.4 : 0), 0.28, 2.2, 0.28, 0, 0xded3b4);
              poles += 1;
            }
          }
        } else {
          this.put(this.cornerCurbs, bends, world.x, gy, world.z, CELL_SIZE, 1, CELL_SIZE, bend, 0xd2c8b4);
          this.put(this.corners, bends, world.x, gy, world.z, CELL_SIZE, 1, CELL_SIZE, bend, asphalt);
          bends += 1;
        }
      }
      if (isLine(city, index) || isPipe(city, index)) {
        // 0.135: one combined utility line, shown as power poles with wires on the sidewalk side. No visible pipes.
        const laid = this.layUtility(city, index, poles, cables);
        poles = laid.poles;
        cables = laid.cables;
      }

      if (city.levels[index] > 0) {
        const shape =
          city.zones[index] === Zone.Farm
            ? modelForFarm(city.skills[index])
            : city.zones[index] === Zone.Mine
              ? modelForMine(city.skills[index])
            : city.zones[index] === Zone.Lumber
              ? modelForLumber(city.skills[index])
            : modelForBuilding(city, index);
        if (shape) {
          const powered = (city.utility[index] & (POWER_BIT | WATER_BIT)) === (POWER_BIT | WATER_BIT);
          const nightWarm = this.nightLit && (city.utility[index] & POWER_BIT) !== 0;
          // Houses face their street and get a small colour variation (one fixed tint per cell).
          const plain = city.zones[index] === Zone.Farm || city.zones[index] === Zone.Mine || city.zones[index] === Zone.Lumber;
          const tint = plain || city.progress?.looks?.[index]?.wall !== undefined ? 0xffffff : HOUSE_TINTS[scatter(x * 7 + 3, y * 5 + 1) % HOUSE_TINTS.length];
          const base = powered ? (nightWarm ? 0xfff1d2 : 0xffffff) : 0xc8c2bd;
          const storedRot = cityBuildingRot(city, index);
          const bRot = storedRot !== null ? cityRotYaw(storedRot) : (plain ? 0 : roadFacing(city, x, y));
          const bY = this.heightOf(index);
          const lot = city.zones[index] === Zone.Residential ? homeShift(baseKey(shape.key)) : null;
          const hx = world.x + (lot ? lot.x * Math.cos(bRot) + lot.z * Math.sin(bRot) : 0);
          const hz = world.z + (lot ? lot.z * Math.cos(bRot) - lot.x * Math.sin(bRot) : 0);
          this.placeModel(shape.key, hx, hz, multiplyColor(base, tint), index, bY, bRot);
          if (city.zones[index] === Zone.Farm) {
            this.farmSpots.push({
              cell: index,
              x: world.x,
              y: bY,
              z: world.z,
              yaw: bRot,
              herd: (city.skills[index] & 0b1000) !== 0,
            });
          }
          if (!plain) {
            const added = this.placeBuildingDetails(shape.key, world.x, bY, world.z, bRot, x, y, roofDetailCount, roofMastCount);
            roofDetailCount = added.details;
            roofMastCount = added.masts;
            if (lot) this.placeHomeGarden(city, index, world.x, world.z, bRot, x, y, yardCounts);
            else if (baseKey(shape.key) === "shop") this.placeShopYard(city, world.x, world.z, bRot, x, y, yardCounts);
            if (city.zones[index] === Zone.Residential) {
              this.placeHouseUpgrades(city, index, shape.key, world.x, bY, world.z, bRot, yardCounts);
            }
          }
        }
      }

      const service = city.services[index];
      if (service === ServiceKind.Wheel) this.wheelCells.push(index);
      if (service === ServiceKind.Lamp) {
        // Poles and night glow are drawn in paintLocalLights.
      } else {
      const served = cityServiceModel(service);
      if (served) {
        const airportLit =
          !isHubService(service) || (city.utility[index] & (POWER_BIT | WATER_BIT)) === (POWER_BIT | WATER_BIT);
        const nightWarm = this.nightLit && airportLit && (city.utility[index] & POWER_BIT) !== 0;
        const lot = service === ServiceKind.Tierpark && isBigTierpark(city, index);
        const bigAir = service === ServiceKind.Airport && isBigAirport(city, index);
        const lotSide = lot || service === ServiceKind.Seaworld ? tierparkRoadSide(city, index) : null;
        const dir = service === ServiceKind.Harbor ? waterDir(city, x, y) : null;
        const storedServiceRot = (!dir && !lot && !bigAir && service !== ServiceKind.Seaworld) ? cityBuildingRot(city, index) : null;
        const facing = service === ServiceKind.Parking ? cityRotYaw(parkingRot(city, index)) : storedServiceRot !== null ? cityRotYaw(storedServiceRot) : dir ? Math.atan2(dir.dx, dir.dy) : lotSide ? Math.atan2(lotSide.dx, lotSide.dy) : service === ServiceKind.Tierpark ? roadFacing(city, x, y) : 0;
        // Old saves keep a one-cell park or airport: compact models that fit strictly inside 1×1.
        const key =
          service === ServiceKind.Tierpark && !lot ? "tierparkSmall"
          : service === ServiceKind.Airport && !bigAir ? "airportSmall"
          : isOwnHome(service) ? inLook(served, city.progress?.looks?.[index]).key
          : served.key;
        // Push the harbor into the sea; center the 3×2 airport on its 6-cell lot (+CELL_SIZE/2 in Z).
        const harborPush = dir ? HARBOR_SEA_PUSH : 0;
        const hx = world.x + (dir ? dir.dx * harborPush : 0);
        const hz = world.z + (dir ? dir.dy * harborPush : bigAir ? CELL_SIZE * 0.5 : 0);
        // Chairlifts are drawn whole by the ski layer, turned to face their summit
        if (service === ServiceKind.SkiLift || service === ServiceKind.Skatepark || isFunparkService(service)) { /* see SkiResortLayer, FunparkLayer and SkateparkLayer */ }
        else this.placeModel(key, hx, hz, airportLit ? (nightWarm ? 0xfff1d2 : 0xffffff) : 0xc8c2bd, index, isWater(city, index) ? BOAT_SEA_Y : this.heightOf(index), facing);
      } else if (!isRoad(city, index) && !isLine(city, index) && !isPipe(city, index) && city.zones[index] === Zone.None && city.services[index] === ServiceKind.None && !isWater(city, index) && !isBeach(city, index)) {
        if (this.clearing.has(index)) {
          this.takePlantsAway(index);
          this.endStaticCell(index);
          continue;
        }
        const crowded = (tufts >= greenCaps.tufts ? 1 : 0) | (wildBushCount >= greenCaps.bushes ? 2 : 0) | (wildFlowerCount >= greenCaps.flowers ? 4 : 0) | (wildFernCount >= greenCaps.ferns ? 8 : 0);
        // Only this neighbourhood is painted: what is still right simply stays standing
        if (this.staticPartial && this.greenery.remembered(index)) continue;
        const kept = this.greenery.recall(index, crowded);
        if (kept) {
          this.greenery.stands(index, kept);
          // Nothing was built near this meadow since: put the same trees, rocks and flowers back
          for (const item of kept) {
            if (item.mesh === this.tufts) { if (tufts < greenCaps.tufts) item.copyTo(tufts++); else item.lastSlot = -1; }
            else if (item.mesh === this.wildBushes) { if (wildBushCount < greenCaps.bushes) item.copyTo(wildBushCount++); else item.lastSlot = -1; }
            else if (item.mesh === this.wildFlowers) { if (wildFlowerCount < greenCaps.flowers) item.copyTo(wildFlowerCount++); else item.lastSlot = -1; }
            else if (item.mesh === this.wildFerns) { if (wildFernCount < greenCaps.ferns) item.copyTo(wildFernCount++); else item.lastSlot = -1; }
            else {
              const slots = this.treeSlots.has(item.key) ? this.treeSlots : this.rockSlots;
              const slot = slots.get(item.key) ?? 0;
              if ((growInstances(item.mesh, slot), true)) { item.copyTo(slot); slots.set(item.key, slot + 1); }
            }
          }
          continue;
        }
        const shoreHere = this.hasWaterNeighbor(city, x, y);
        if (!shoreHere) this.greenery.start(index, crowded);
        const forest = city.gen?.forest ?? 50;
        const seed = city.gen?.seed ?? 1;
        const biome = city.gen?.biome ?? "temperate";
        const canopy = vegetationRoll(x, y, seed);
        const jx = ((scatter(x + 3, y) % 7) - 3) * 0.7;
        const jz = ((scatter(x, y + 5) % 7) - 3) * 0.7;
        const stoneChance = biome === "arid" ? 36 : biome === "alpine" ? 28 : 16;
        const rockTint =
          biome === "arid" ? 0xf2d2aa
          : biome === "alpine" ? 0xd4dce4
          : biome === "tropical" ? 0xf0e6d4
          : biome === "archipelago" ? 0xebe6dc
          : 0xffffff;
        const shoreSand = vertexSand(city, x, y);
        const oasisNear = biome === "arid" && shoreSand > 0.08;
        const nearCoast = shoreSand > 0.18;
        const cellH = this.heightOf(index);
        // 0.180: Organic multi-octave grove clustering creates real woodlands, clearings & coastal copses.
        const grove = natureCluster(x, y, seed);
        const groveMod = grove > 0.56 ? 1.48 : grove > 0.42 ? 1.0 : grove > 0.3 ? 0.52 : 0.18;
        // 0.211.2: Natural alpine treeline (Baumgrenze) for all biomes:
        // Lowlands get full forests, mid-mountain slopes transition to sparser conifers,
        // and high snowy peaks & ski bowls stay clean open snow & rock.
        const snowLine = snowLineOf(city.gen);
        const treelineStart = snowLine * 0.46;
        const treelineEnd = snowLine - 1.4;
        const aboveTreeline = cellH >= treelineEnd;
        const inSubAlpine = cellH >= treelineStart * 0.82;
        const alpineFade = cellH <= treelineStart
          ? 1
          : Math.max(0, 1 - (cellH - treelineStart) / Math.max(1, treelineEnd - treelineStart));
        // Issue #197: Check exact jittered world position against ski pistes & snowy summits for BOTH trees and boulders
        const spotWinterClean = isWinterCleanSpot(world.x + jx, world.z + jz, cellH);
        const baseForest = oasisNear ? Math.max(forest * 0.78, 56) : forest * 0.74;
        const treeThreshold = Math.min(94, baseForest * groveMod) * (0.14 + 0.86 * alpineFade * alpineFade);
        if (!aboveTreeline && !spotWinterClean && canopy < treeThreshold) {
          const hHash = scatter(x, y);
          const groveTone = terrainNoise(x, y, seed + 511, 0.075);
          const alpineScale = cellH > treelineStart ? 0.78 + alpineFade * 0.22 : 1.0;
          const tall = ((biome === "alpine" ? 2.68 : biome === "tropical" ? 2.86 : 2.12) + (hHash % 6) * 0.34) * alpineScale;
          let treeIdx = hHash % 6;
          if (inSubAlpine) {
            // Sub-alpine mountain slopes: conifers/spruce only (never broadleaf or palms on snowy flanks)
            treeIdx = 3 + (hHash % 3);
          } else if (biome === "alpine") {
            treeIdx = cellH < 1.25 && (hHash % 7) === 0 ? 1 : 3 + (hHash % 3);
          } else if (biome === "arid") {
            treeIdx = oasisNear ? ((hHash % 10) < 7 ? 6 : 5) : ((hHash % 10) < 6 ? 7 : 5);
          } else if (biome === "tropical") {
            treeIdx = nearCoast
              ? ((hHash % 10) < 7 ? 6 : hHash % 3)
              : ((hHash % 10) < 4 ? 6 : (hHash % 10) < 8 ? hHash % 3 : 5);
          } else if (biome === "archipelago") {
            treeIdx = nearCoast
              ? ((hHash % 10) < 5 ? 6 : (hHash % 10) < 8 ? 5 : 7)
              : ((hHash % 10) < 3 ? 7 : (hHash % 10) < 6 ? 5 : hHash % 3);
          } else {
            // Temperate: regional groves (pine/spruce stands on higher ridges, broadleaf copses in valleys)
            if (cellH > 2.4 && groveTone > 0.48) treeIdx = 3 + (hHash % 3);
            else if (groveTone < 0.34) treeIdx = (hHash % 10) < 8 ? hHash % 3 : 7;
            else treeIdx = (hHash % 12) === 0 ? 7 : hHash % 6;
          }
          const key = `tree${treeIdx}`;
          const mesh = this.treeMeshes.get(key) ?? this.treeMeshes.get("tree0");
          const slot = this.treeSlots.get(key) ?? this.treeSlots.get("tree0") ?? 0;
          const tx = world.x + jx;
          const tz = world.z + jz;
          if (mesh && (growInstances(mesh, slot), true)) {
            // Curated diorama foliage tints per biome with regional grove harmony
            const cRoll = scatter(x + 17, y + 29) % 24;
            let treeTint = 0xffffff;
            if (cellH > treelineStart + (treelineEnd - treelineStart) * 0.38) {
              treeTint = cRoll < 9 ? 0xeaf4fa : cRoll < 17 ? 0xd8e9f2 : 0xc6dce8;
            } else if (biome === "alpine") {
              treeTint = cellH > 3.8
                ? (cRoll < 12 ? 0xeef6fa : 0xdcebf0)
                : cRoll < 7 ? 0xc6ded0
                : cRoll < 15 ? 0xd6eadc
                : 0xb6d2c2;
            } else if (biome === "arid") {
              treeTint = oasisNear
                ? (cRoll < 8 ? 0x9cd874 : cRoll < 16 ? 0xb4e68a : 0xc8ee9e)
                : (cRoll < 8 ? 0xd8c688 : cRoll < 16 ? 0xc8bc7c : 0xe4d69c);
            } else if (biome === "tropical") {
              treeTint = treeIdx === 6
                ? (cRoll < 10 ? 0xe6fcc0 : cRoll < 18 ? 0xffffff : 0xd2f49c)
                : cRoll <= 1 ? 0xfff08a
                : cRoll <= 4 ? 0xe4fc9c
                : cRoll <= 12 ? 0xcff896
                : 0xffffff;
            } else if (biome === "archipelago") {
              treeTint = treeIdx === 6
                ? (cRoll < 12 ? 0xf2f9d4 : 0xffffff)
                : cRoll === 0 ? 0xffc8d6
                : cRoll <= 2 ? 0xffe094
                : cRoll <= 9 ? 0xe8f6be
                : cRoll <= 17 ? 0xf4f9dc
                : 0xffffff;
            } else if (treeIdx < 3) {
              // Broadleaf trees: coherent warm sunlit olive, golden-amber autumn groves & rare blossom accents
              if (groveTone > 0.72 && cRoll < 8) {
                treeTint = cRoll < 3 ? 0xffd076 : cRoll < 6 ? 0xf4b268 : 0xffe08e;
              } else {
                treeTint =
                  cRoll === 0 ? 0xffc4d4
                  : cRoll <= 2 ? 0xffd47c
                  : cRoll <= 9 ? 0xedf6be
                  : cRoll <= 16 ? 0xf5f9dc
                  : cRoll <= 21 ? 0xffffff
                  : 0xdcecc8;
              }
            } else {
              // Conifers & cypresses: rich varied pine greens
              treeTint = cRoll < 8 ? 0xecf6e8 : cRoll < 16 ? 0xffffff : 0xdcead8;
            }
            const sx = (treeIdx === 7 ? 1.85 : 2.25) + (canopy % 3) * 0.34 + ((hHash >>> 3) % 3) * 0.14;
            const sz = (treeIdx === 7 ? 1.85 : 2.25) + ((canopy + 1) % 3) * 0.32 + ((hHash >>> 5) % 3) * 0.14;
            const leanX = (((hHash >>> 7) % 7) - 3) * 0.017;
            const leanZ = (((hHash >>> 10) % 7) - 3) * 0.017;
            if (this.isDryLandDecor(city, tx, tz)) {
              this.putEuler(mesh, slot, tx, cityGroundY(city, tx, tz) - 0.04, tz, sx, tall * 1.14, sz, leanX, (hHash % 12) * 0.52, leanZ, treeTint);
              this.treeSlots.set(key, slot + 1);
            }
          }
          // 0.175: Woodland undergrowth (ferns, bushes & mossy boulders around trees).
          if (this.quality.level !== "low" && cellH < treelineStart + 1.5) {
            const winterUndergrowth = isWinterCleanSpot(world.x, world.z, cellH);
            const hU = scatter(x * 17 + 5, y * 23 + 11);
            const { bushes: bushCap, ferns: fernCap } = greenCaps;
            const bushChance = biome === "tropical" ? 68 : biome === "temperate" ? 56 : biome === "alpine" ? 44 : biome === "archipelago" ? 50 : 28;
            if (!winterUndergrowth && vegetationRoll(x + 29, y + 13, seed) < bushChance && wildBushCount < bushCap) {
              const bx = world.x + ((hU % 9) - 4) * 0.72;
              const bz = world.z + (((hU >>> 4) % 9) - 4) * 0.72;
              const bsc = 0.85 + ((hU >>> 8) % 5) * 0.18;
              const bushTint =
                biome === "arid" ? (oasisNear ? 0x92c868 : 0xc6b474)
                : biome === "alpine" ? 0x8eb89e
                : biome === "tropical" ? 0x7ce678
                : biome === "archipelago" ? 0xa6dc86
                : (hU % 4 === 0 ? 0xcce896 : 0xffffff);
              if (this.isDryLandDecor(city, bx, bz)) {
                this.put(this.wildBushes, wildBushCount, bx, cityGroundY(city, bx, bz) - 0.04, bz, bsc, bsc * 0.9, bsc, (hU % 12) * 0.52, bushTint);
                wildBushCount += 1;
              }
            }
            const fernChance = biome === "tropical" ? 76 : biome === "temperate" ? 52 : biome === "alpine" ? 38 : biome === "archipelago" ? 44 : oasisNear ? 48 : 8;
            if (!winterUndergrowth && vegetationRoll(x + 37, y + 7, seed) < fernChance && wildFernCount < fernCap) {
              const fx = world.x + (((hU >>> 2) % 9) - 4) * 0.76;
              const fz = world.z + (((hU >>> 6) % 9) - 4) * 0.76;
              const fsc = 0.95 + ((hU >>> 10) % 4) * 0.22;
              const fernTint = biome === "tropical" ? 0x8ef282 : biome === "alpine" ? 0xa8cca8 : 0xffffff;
              if (this.isDryLandDecor(city, fx, fz)) {
                this.put(this.wildFerns, wildFernCount, fx, cityGroundY(city, fx, fz) - 0.02, fz, fsc, fsc, fsc, (hU % 10) * 0.62, fernTint);
                wildFernCount += 1;
              }
            }
            if (vegetationRoll(x + 19, y + 3, seed) < (biome === "alpine" ? 56 : biome === "arid" ? 50 : 36)) {
              const ox = ((scatter(x + 7, y) % 9) - 4) * 0.58;
              const oz = ((scatter(x, y + 11) % 9) - 4) * 0.58;
              if (!isWinterCleanSpot(tx + ox, tz + oz, cellH)) {
                this.placeRock(x, y, tx + ox, tz + oz, city, biome, rockTint, true);
              }
            }
          }
        } else if (!cellFlattened(city, index) && cellH > 0.16 && !spotWinterClean && !isWinterCleanSpot(world.x, world.z, cellH)) {
          const { tufts: tuftCap, bushes: bushCap, flowers: flowerCap, ferns: fernCap } = greenCaps;
          const tuftChance = this.quality.level === "low" ? 40 : biome === "arid" && !oasisNear ? 44 : 80;
          if (vegetationRoll(x + 2, y + 9, seed) < tuftChance && tufts < tuftCap) {
            const tuftCount = this.quality.level === "low" ? 1 : 2 + (canopy % 3);
            for (let ti = 0; ti < tuftCount && tufts < tuftCap; ti += 1) {
              const h = scatter(x * 13 + ti * 7, y * 17 + ti * 11);
              const ox = ((h % 11) - 5) * 0.72;
              const oz = (((h >>> 4) % 11) - 5) * 0.72;
              const tx = world.x + ox;
              const tz = world.z + oz;
              const sc = 1.12 + ((h >>> 8) % 5) * 0.18;
              const tuftTint =
                biome === "arid" ? (oasisNear ? 0xa4d47c : 0xdcc07a)
                : biome === "alpine" ? 0xc8e4d0
                : biome === "tropical" ? 0xc2f294
                : biome === "archipelago" ? 0xd8f0aa
                : (h % 9 === 0 ? 0xf2f4c4 : h % 3 === 0 ? 0xedf6d8 : 0xffffff);
              if (this.isDryLandDecor(city, tx, tz)) {
                this.put(this.tufts, tufts, tx, cityGroundY(city, tx, tz) - 0.02, tz, sc, sc * (0.95 + ((h >>> 11) % 3) * 0.18), sc, ((h >>> 13) % 12) * 0.52, tuftTint);
                tufts += 1;
              }
            }
          }
          // 0.175: Open-meadow bushes, wildflowers, ferns & rocky slope scree
          const hM = scatter(x * 31 + 3, y * 19 + 9);
          const meadowBushChance = biome === "arid" ? (oasisNear ? 46 : 30) : biome === "tropical" ? 56 : biome === "alpine" ? 40 : 48;
          if (vegetationRoll(x + 23, y + 17, seed) < meadowBushChance && wildBushCount < bushCap) {
            const bx = world.x + ((hM % 9) - 4) * 0.74;
            const bz = world.z + (((hM >>> 4) % 9) - 4) * 0.74;
            const bsc = 0.78 + ((hM >>> 8) % 5) * 0.18;
            const bushTint =
              biome === "arid" ? (oasisNear ? 0x98cc6e : 0xd0ba7a)
              : biome === "alpine" ? 0x92baa0
              : biome === "tropical" ? 0x80e87a
              : biome === "archipelago" ? 0xacdf8a
              : (hM % 3 === 0 ? 0xd4ec9c : 0xffffff);
            if (this.isDryLandDecor(city, bx, bz)) {
              this.put(this.wildBushes, wildBushCount, bx, cityGroundY(city, bx, bz) - 0.04, bz, bsc, bsc * 0.88, bsc, (hM % 12) * 0.52, bushTint);
              wildBushCount += 1;
            }
          }
          // 0.180: Sunlit open clearings bloom with coherent wildflower meadow patches
          const meadowBoost = grove < 0.44 ? 1.38 : 0.72;
          const flowerBase = biome === "temperate" ? 52 : biome === "tropical" ? 58 : biome === "archipelago" ? 48 : biome === "alpine" ? 38 : oasisNear ? 46 : 10;
          const flowerChance = Math.min(92, flowerBase * meadowBoost);
          if (vegetationRoll(x + 41, y + 29, seed) < flowerChance && wildFlowerCount < flowerCap) {
            const patchTone = terrainNoise(x, y, seed + 733, 0.12);
            const fCount = this.quality.level === "low" ? 1 : grove < 0.36 ? 2 + (hM % 2) : 1 + (hM % 2);
            for (let fi = 0; fi < fCount && wildFlowerCount < flowerCap; fi += 1) {
              const hf = scatter(x * 19 + fi * 13, y * 29 + fi * 7);
              const fx = world.x + ((hf % 11) - 5) * 0.7;
              const fz = world.z + (((hf >>> 4) % 11) - 5) * 0.7;
              const fsc = 1.05 + ((hf >>> 8) % 4) * 0.2;
              const flowerTint =
                biome === "tropical" ? (patchTone > 0.55 ? 0xffd2ee : 0xffe4b8)
                : biome === "alpine" ? (patchTone > 0.52 ? 0xd8ecff : 0xffffff)
                : biome === "arid" ? 0xffe8a8
                : patchTone < 0.34 ? 0xfff2a6
                : patchTone < 0.62 ? 0xffffff
                : patchTone < 0.82 ? 0xe4d6ff
                : 0xffd8cc;
              if (this.isDryLandDecor(city, fx, fz)) {
                this.put(this.wildFlowers, wildFlowerCount, fx, cityGroundY(city, fx, fz) - 0.02, fz, fsc, fsc, fsc, (hf % 12) * 0.52, flowerTint);
                wildFlowerCount += 1;
              }
            }
          }
          const meadowFernChance = biome === "tropical" ? 54 : biome === "temperate" ? 28 : biome === "archipelago" ? 30 : biome === "alpine" ? 20 : oasisNear ? 34 : 6;
          if (vegetationRoll(x + 53, y + 11, seed) < meadowFernChance && wildFernCount < fernCap) {
            const fx = world.x + (((hM >>> 3) % 9) - 4) * 0.75;
            const fz = world.z + (((hM >>> 7) % 9) - 4) * 0.75;
            const fsc = 0.88 + ((hM >>> 11) % 4) * 0.18;
            if (this.isDryLandDecor(city, fx, fz)) {
              this.put(this.wildFerns, wildFernCount, fx, cityGroundY(city, fx, fz) - 0.02, fz, fsc, fsc, fsc, (hM % 10) * 0.62, biome === "tropical" ? 0x90f084 : 0xffffff);
              wildFernCount += 1;
            }
          }
          // Slope-aware rocks & boulders (steeper hillsides get richer scree clusters)
          const slopeApprox = Math.abs(cellHeight(city, x + 1, y) - cellH) + Math.abs(cellHeight(city, x, y + 1) - cellH);
          const rockRoll = slopeApprox > 0.45 ? stoneChance * 1.45 : stoneChance * 0.75;
          if (vegetationRoll(x + 11, y + 5, seed) < rockRoll) {
            this.placeRock(x, y, world.x + jx, world.z + jz, city, biome, rockTint, slopeApprox < 0.5);
          }
        } else if (!spotWinterClean && vegetationRoll(x + 11, y + 5, seed) < stoneChance * 1.25) {
          this.placeRock(x, y, world.x + jx, world.z + jz, city, biome, rockTint, false);
        }
        // 0.161: Inland lake & grassy shoreline dressing (reeds, rounded shoreline stones, small wooden piers).
        this.greenery.stop((tufts >= greenCaps.tufts ? 1 : 0) | (wildBushCount >= greenCaps.bushes ? 2 : 0) | (wildFlowerCount >= greenCaps.flowers ? 4 : 0) | (wildFernCount >= greenCaps.ferns ? 8 : 0));
        if (shoreHere) {
          const shore = this.placeShoreDetails(
            city,
            x,
            y,
            world.x,
            world.z,
            biome,
            false,
            pierCells,
            shoreReedCount,
            shorePierCount,
            beachStoneCount,
          );
          shoreReedCount = shore.reeds;
          shorePierCount = shore.piers;
          beachStoneCount = shore.stones;
        }
      } else if (
        isBeach(city, index) &&
        !isCellCleared(city, index) &&
        !this.coast.claims(city, index) &&
        !isRoad(city, index) &&
        !isLine(city, index) &&
        !isPipe(city, index) &&
        city.zones[index] === Zone.None &&
        city.services[index] === ServiceKind.None &&
        !isWater(city, index)
      ) {
        const biome = city.gen?.biome ?? "temperate";
        const dir = waterDir(city, x, y);
        const shoreYaw = Math.atan2(dir.dx, dir.dy);
        const h = scatter(x * 3 + 7, y * 5 + 13);
        const tx = -dir.dy;
        const tz = dir.dx;
        const along = ((h % 7) - 3) * 0.72;
        // Dry landward offset (away from water) vs shoreline offset (towards water)
        const landX = world.x - dir.dx * 1.9 + tx * along;
        const landZ = world.z - dir.dy * 1.9 + tz * along;
        const shoreX = world.x + dir.dx * 1.05 + tx * along * 0.85;
        const shoreZ = world.z + dir.dy * 1.05 + tz * along * 0.85;
        const roll = h % 100;
        if ((biome === "tropical" || biome === "archipelago") && roll < 11) {
          const gy = cityGroundY(city, landX, landZ);
          const palmMesh = this.treeMeshes.get("tree6");
          const palmSlot = this.treeSlots.get("tree6") ?? 0;
          if (palmMesh && (growInstances(palmMesh, palmSlot), true) && gy > 0.12) {
            const psc = 2.05 + ((h >>> 4) % 4) * 0.24;
            const ptall = 2.4 + ((h >>> 6) % 4) * 0.3;
            this.putEuler(palmMesh, palmSlot, landX, gy - 0.05, landZ, psc, ptall, psc, 0.02, shoreYaw + ((h % 5) - 2) * 0.35, 0.02, 0xf2fad4);
            this.treeSlots.set("tree6", palmSlot + 1);
          }
        } else if (roll < 24 && beachGrassCount < 320) {
          const gy = cityGroundY(city, landX, landZ);
          const sc = 0.85 + ((h >>> 4) % 4) * 0.16;
          const tint =
            biome === "arid" ? 0xa8d678
            : biome === "alpine" ? 0xc8dcd0
            : biome === "tropical" ? 0xc6ec92
            : 0xffffff;
          if (this.isDryLandDecor(city, landX, landZ)) this.put(this.beachGrass, beachGrassCount, landX, gy - 0.03, landZ, sc, sc * 1.05, sc, (h % 12) * 0.52, tint);
          beachGrassCount += 1;
        } else if (roll < 42 && beachStoneCount < 260) {
          const gy = cityGroundY(city, shoreX, shoreZ);
          const sc = 0.8 + ((h >>> 3) % 5) * 0.18;
          const stoneTint =
            biome === "arid" ? 0xf0cfa6
            : biome === "alpine" ? 0xd2dae2
            : biome === "tropical" ? 0xf4ead6
            : 0xffffff;
          this.put(this.beachStones, beachStoneCount, shoreX, gy - 0.05, shoreZ, sc, sc * 0.9, sc, (h % 10) * 0.62, stoneTint);
          beachStoneCount += 1;
        } else if (roll < 50 && beachPilingCount < 140) {
          const gy = cityGroundY(city, shoreX, shoreZ);
          const sc = 0.9 + ((h >>> 5) % 3) * 0.12;
          this.put(this.beachPilings, beachPilingCount, shoreX, gy - 0.06, shoreZ, sc, sc, sc, shoreYaw + 0.15, 0xffffff);
          beachPilingCount += 1;
        } else if (roll < 57 && biome !== "alpine" && beachParasolCount < 90 && this.quality.level !== "low") {
          const gy = cityGroundY(city, landX, landZ);
          if (gy > 0.18) {
            const parasolColors = biome === "tropical"
              ? [0xff5e5b, 0x16a3a6, 0xffbe3b, 0xf472b6]
              : [0xd84b36, 0x2a6991, 0xe4a732, 0x2d8b7b];
            const tint = parasolColors[(h >>> 4) % parasolColors.length]!;
            this.put(this.beachParasols, beachParasolCount, landX, gy - 0.02, landZ, 1.05, 1.05, 1.05, shoreYaw + ((h % 5) - 2) * 0.25, tint);
            beachParasolCount += 1;
          }
        } else {
          const shore = this.placeShoreDetails(
            city,
            x,
            y,
            world.x,
            world.z,
            biome,
            true,
            pierCells,
            shoreReedCount,
            shorePierCount,
            beachStoneCount,
          );
          shoreReedCount = shore.reeds;
          shorePierCount = shore.piers;
          beachStoneCount = shore.stones;
        }
      }
      }
      this.endStaticCell(index);
    }

    if (this.staticPartial) {
      this.flushStaticTouched();
      if (paintCount > 0) {
        this.soon("outlines", () => this.rebuildBuildingOutlines());
        this.soon("lights", () => this.paintLocalLights());
        this.lumber.sync(city);
        this.buildingAnim.sync(city);
        this.coast.sync(city);
      }
      this.placeAllBadges(city, overlays);
      this.backyardLife.setSpots(this.backyardSpots);
      this.farmWorkers.setSpots(this.farmSpots);
      this.paintPlanes();
      this.paintBoats();
      this.paintCranes();
      this.staticPartial = false;
      return;
    }
    this.staticHaveSlots = true;

    this.finish(this.curbs, curbs);
    this.finish(this.cornerCurbs, bends);
    this.finish(this.asphalt, roads);
    this.finish(this.corners, bends);
    for (const [kind, tile] of this.roadTiles) {
      this.finish(tile, this.roadTileSlots.get(kind) ?? 0);
      const ramp = this.roadTileRamps.get(kind);
      if (ramp) ramp.needsUpdate = true;
      const diag = this.roadTileDiags.get(kind);
      if (diag) diag.needsUpdate = true;
    }
    this.finish(this.markings, marks);
    this.finish(this.streetMarks, streetMarkCount);
    const lowGfx = this.quality.level === "low";
    this.finish(this.streetSigns, lowGfx ? 0 : streetSignCount);
    this.finish(this.streetPostboxes, lowGfx ? 0 : streetPostboxCount);
    this.finish(this.streetPlanters, lowGfx ? 0 : streetPlanterCount);
    this.finish(this.streetHydrants, lowGfx ? 0 : streetHydrantCount);
    this.finish(this.streetBins, lowGfx ? 0 : streetBinCount);
    this.finish(this.streetShelters, lowGfx ? 0 : streetShelterCount);
    this.finish(this.homeLots, yardCounts.lots);
    this.finish(this.yardHedges, yardCounts.hedges);
    this.finish(this.yardFences, yardCounts.fences);
    this.finish(this.yardFlowers, yardCounts.flowers);
    this.finish(this.backyardPatios, yardCounts.patios);
    this.finish(this.backyardTables, yardCounts.tables);
    this.finish(this.backyardBeds, yardCounts.beds);
    this.finish(this.backyardTrees, yardCounts.trees);
    this.finish(this.backyardSheds, yardCounts.sheds);
    this.finish(this.backyardGrills, yardCounts.grills);
    this.finish(this.upgradePools, yardCounts.pools);
    this.finish(this.upgradeSolars, yardCounts.solars);
    this.finish(this.upgradePavilions, yardCounts.pavilions);
    this.finish(this.upgradeGarages, yardCounts.garages);
    this.finish(this.upgradeGreenhouses, yardCounts.greenhouses);
    this.finish(this.upgradeSitesP1, yardCounts.sitesP1);
    this.finish(this.upgradeSitesP2, yardCounts.sitesP2);
    this.finish(this.upgradeSitesP3, yardCounts.sitesP3);
    this.backyardLife.setSpots(this.backyardSpots);
    this.farmWorkers.setSpots(this.farmSpots);
    this.finish(this.roofDetails, roofDetailCount);
    this.finish(this.roofMasts, roofMastCount);
    this.soon("outlines", () => this.rebuildBuildingOutlines());
    this.finish(this.buildings, homes);
    this.finish(this.roofs, roofs);
    this.finish(this.services, plants);
    this.finish(this.cables, cables);
    this.finish(this.poles, poles);
    this.finish(this.pipeMesh, pipes);
    for (const [key, instances] of this.treeMeshes) this.finish(instances, this.treeSlots.get(key) ?? 0);
    this.lumber.sync(city);
    this.buildingAnim.sync(city);
    for (const [key, instances] of this.rockMeshes) this.finish(instances, this.rockSlots.get(key) ?? 0);
    this.finish(this.stones, 0);
    this.finish(this.lakes, lakes);
    this.finish(this.tufts, tufts);
    this.finish(this.roadEndCaps, roadEndCaps);
    this.finish(this.beachStones, beachStoneCount);
    this.coast.sync(city);
    this.finish(this.beachGrass, this.quality.level === "low" ? 0 : beachGrassCount);
    this.finish(this.beachPilings, beachPilingCount);
    this.finish(this.beachParasols, this.quality.level === "low" ? 0 : beachParasolCount);
    this.finish(this.shoreReeds, this.quality.level === "low" ? 0 : shoreReedCount);
    this.finish(this.waterLilies, this.quality.level === "low" ? 0 : waterLilyCount);
    this.finish(this.shorePiers, shorePierCount);
    this.finish(this.rusticBridges, rusticBridgeCount);
    this.finish(this.wildBushes, wildBushCount);
    this.finish(this.wildFlowers, wildFlowerCount);
    this.finish(this.wildFerns, wildFernCount);
    for (const key of [...this.lookedKeys]) if (!this.modelSlot.get(key)) this.dropLooked(key, this.models.get(key)!);
    for (const [key, instances] of this.models) this.finish(instances, this.modelSlot.get(key) ?? 0);
    // Each has a mesh of its own, so what is out of sight is not drawn
    for (const key of this.lookedKeys) this.models.get(key)!.computeBoundingSphere();
    this.placeAllBadges(city, overlays);
    this.paintPlanes();
    this.paintBoats();
    this.paintCranes();
    this.soon("lights", () => this.paintLocalLights());
  }

  setPreview(city: CityState, cells: number[], legal: boolean[], radius = 0, supplied: boolean[] = [], decks: boolean[] = []): void {
    cells.forEach((index, slot) => {
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      const deck = decks[slot] === true;
      const color = !legal[slot] ? 0xff6b5b : deck ? 0xc4d98a : supplied[slot] === false ? 0xffc14a : 0xb8ff4a;
      if (deck) {
        const elev = previewDeckHeight(city, index, cells, decks);
        this.put(this.preview, slot, world.x, elev, world.z, CELL_SIZE * 0.96, 0.28, CELL_SIZE * 0.96, 0, color);
        return;
      }
      // Sit on the sloping ground mesh (not a flat slab at cellHeight).
      const surface = cellSurface(city, index);
      const thick = 0.34;
      this.putEuler(
        this.preview,
        slot,
        world.x,
        surface.elev + thick * 0.5 + 0.05,
        world.z,
        CELL_SIZE * 0.96,
        thick,
        CELL_SIZE * 0.96,
        surface.rx,
        0,
        surface.rz,
        color,
      );
    });
    this.finish(this.preview, cells.length);
    this.rangeArea.show(city, radius > 0 && legal[0] ? cells[0]! : -1, radius);
    if (cells.length === 0 && this.buildGhostGroup) {
      this.buildGhostGroup.visible = false;
    }
  }

  /**
   * 0.201: Show a crisp 3D translucent building ghost + tile outline + directional arrow
   * on the target cell whenever a single-building placement is pending (works on touch & desktop).
   */
  setBuildGhost(
    city: CityState,
    spec: { cell: number; tool: string; rot: number; ok: boolean; serviceKind?: number; zone?: number; level?: number; tune?: FunparkTune } | null,
  ): void {
    if (!spec || spec.cell < 0 || spec.cell >= city.width * city.height) {
      if (this.buildGhostGroup) this.buildGhostGroup.visible = false;
      return;
    }
    if (!this.buildGhostGroup) {
      const group = new THREE.Group();
      group.renderOrder = 14;
      // Nearly solid and in the real colours, so small things like the snow cannon stay readable
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, opacity: 0.93 });
      const rimMat = new THREE.MeshBasicMaterial({ color: 0xe6ff99, transparent: true, opacity: 0.92, depthWrite: false });
      const arrowMat = new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.95, depthWrite: false });

      const rim = new THREE.Group();
      const s = CELL_SIZE * 0.96;
      const t = 0.36;
      const h = 0.22;
      const edgeX = new THREE.BoxGeometry(s, h, t);
      const edgeZ = new THREE.BoxGeometry(t, h, s);
      const n = new THREE.Mesh(edgeX, rimMat); n.position.set(0, 0.24, -s * 0.5);
      const so = new THREE.Mesh(edgeX, rimMat); so.position.set(0, 0.24, s * 0.5);
      const w = new THREE.Mesh(edgeZ, rimMat); w.position.set(-s * 0.5, 0.24, 0);
      const e = new THREE.Mesh(edgeZ, rimMat); e.position.set(s * 0.5, 0.24, 0);
      rim.add(n, so, w, e);

      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.5), arrowMat);
      shaft.position.set(0, 0.36, CELL_SIZE * 0.52);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.35, 3), arrowMat);
      head.rotation.x = Math.PI / 2;
      head.position.set(0, 0.36, CELL_SIZE * 0.7);
      arrow.add(shaft, head);

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE * 0.65, 3.2, CELL_SIZE * 0.65), mat);
      mesh.renderOrder = 14;
      // The uphill side of a pad is still in the ground: that part shines through faintly
      const buried = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, depthFunc: THREE.GreaterDepth }));
      buried.renderOrder = 13;
      group.add(rim, arrow, mesh, buried);
      this.buildGhostBuried = buried;
      this.scene.add(group);
      this.buildGhostGroup = group;
      this.buildGhostMesh = mesh;
      this.buildGhostMat = mat;
      this.buildGhostRimMat = rimMat;
      this.buildGhostArrowMat = arrowMat;
      this.buildGhostArrow = arrow;
      this.buildGhostRim = rim;
    }

    let modelKey: string | null = null;
    if (spec.serviceKind) {
      modelKey = spec.serviceKind === ServiceKind.Parking
        ? modelForParking().key
        : spec.serviceKind === ServiceKind.Tourism
          ? modelForTourism().key
          : cityServiceModel(spec.serviceKind)?.key ?? null;
    } else if (spec.tool === "farm") {
      modelKey = modelForFarm(0).key;
    } else if (spec.tool === "mine") {
      modelKey = modelForMine(0).key;
    } else if (spec.tool === "lumber") {
      modelKey = modelForLumber(0).key;
    } else if (spec.zone) {
      modelKey = modelForZone(spec.zone as Parameters<typeof modelForZone>[0], spec.level ?? 1, spec.cell, city)?.key ?? null;
    }

    if (modelKey && modelKey !== this.buildGhostKey) {
      const shape = this.models.get(modelKey)?.geometry ?? (madeWhenSeen(modelKey) ? buildLookedModel(modelKey).geometry : null);
      if (shape && this.buildGhostMesh) {
        this.buildGhostMesh.geometry = shape;
        if (this.buildGhostBuried) this.buildGhostBuried.geometry = shape;
        this.buildGhostKey = modelKey;
      }
    }

    const { x, y } = cellCoords(city, spec.cell);
    const world = cellToWorld(city, x, y);
    const kind = spec.serviceKind ?? 0;
    // A snow park piece turns with its whole frame
    const yaw = isFunparkService(kind) ? 0 : (spec.rot & 3) * (Math.PI / 2);
    ghostSize.set(1, 1, 1);
    const big = kind === ServiceKind.Tierpark || kind === ServiceKind.Airport || kind === ServiceKind.Skatepark || kind === ServiceKind.Seaworld;
    // Same height and tilt as the finished building: level pad, or lying on the slope
    if (isFunparkService(kind)) {
      const pose = funparkPose(city, spec.cell, spec.tune ?? { yaw: spec.rot * 90 }, kind);
      this.buildGhostGroup.position.set(pose.x, pose.y - 0.1, pose.z);
      funparkTurn(pose, kind, this.buildGhostGroup.quaternion, ghostSize);
    } else {
      const ground = kind === ServiceKind.Skatepark ? skateSite(city, spec.cell).y : kind === ServiceKind.Seaworld ? seaworldLevel(city, spec.cell) : kind === ServiceKind.Airport ? airfieldLevel(city, spec.cell, true) : kind === ServiceKind.SnowCannon || kind === ServiceKind.Lamp ? sampleLiveTerrainHeight(city, world.x, world.z) : padHeight(city, spec.cell);
      this.buildGhostGroup.position.set(world.x, ground + 0.04, world.z);
      this.buildGhostGroup.quaternion.identity();
    }
    if (!big) this.finish(this.preview, 0);
    this.buildGhostMesh?.rotation.set(0, yaw, 0);
    this.buildGhostBuried?.rotation.set(0, yaw, 0);
    // A home shows where it will stand on its lot, with the lawn and the drive kept free for upgrades
    const home = spec.zone === Zone.Residential && modelKey !== null;
    const shift = home ? homeShift(baseKey(modelKey!)) : { x: 0, z: 0 };
    for (const part of [this.buildGhostMesh, this.buildGhostBuried]) part?.position.set(shift.x * Math.cos(yaw) + shift.z * Math.sin(yaw), 0, shift.z * Math.cos(yaw) - shift.x * Math.sin(yaw));
    if (home && !this.buildGhostLot && this.buildGhostMat) {
      this.buildGhostLot = new THREE.Mesh(this.homeLots.geometry, this.buildGhostMat);
      this.buildGhostGroup.add(this.buildGhostLot);
    }
    if (this.buildGhostLot) {
      this.buildGhostLot.visible = home;
      this.buildGhostLot.rotation.y = yaw;
    }
    this.buildGhostMesh?.scale.copy(ghostSize);
    this.buildGhostBuried?.scale.copy(ghostSize);
    if (this.buildGhostArrow) {
      this.buildGhostArrow.rotation.set(0, yaw, 0);
      this.buildGhostArrow.visible = spec.serviceKind !== ServiceKind.Tierpark && spec.serviceKind !== ServiceKind.Airport && spec.serviceKind !== ServiceKind.Skatepark && spec.serviceKind !== ServiceKind.Seaworld;
    }
    if (this.buildGhostRim) {
      const wide = kind === ServiceKind.Skatepark;
      this.buildGhostRim.position.x = this.buildGhostRim.position.z = wide ? CELL_SIZE / 2 : 0;
      const spanX = wide ? 4 : kind === ServiceKind.Seaworld || spec.serviceKind === ServiceKind.Tierpark ? 3 : spec.serviceKind === ServiceKind.Airport ? 3 : 1;
      const spanZ = wide ? 4 : kind === ServiceKind.Seaworld || spec.serviceKind === ServiceKind.Tierpark ? 3 : spec.serviceKind === ServiceKind.Airport ? 2 : 1;
      this.buildGhostRim.scale.set(spanX, 1, spanZ);
    }
    if (this.buildGhostMat) {
      this.buildGhostMat.color.setHex(spec.ok ? 0xffffff : 0xff8070);
      this.buildGhostMat.emissive.setHex(spec.ok ? 0x000000 : 0x7c1c14);
    }
    if (this.buildGhostRimMat) {
      this.buildGhostRimMat.color.setHex(spec.ok ? 0xd8ff88 : 0xff6b5b);
    }
    if (this.buildGhostArrowMat) {
      this.buildGhostArrowMat.color.setHex(spec.ok ? 0xf2b33d : 0xff6b5b);
    }
    this.buildGhostGroup.visible = true;
  }

  /** 0.211: Live 3D 2-point chairlift preview (Talstation -> Gipfelstation + cable + pylons). */
  private cannonRing: THREE.Group | null = null;

  /** Area and ring on the ground showing the snowing radius of the selected snow cannon. */
  setSnowCannonRadius(city: CityState | null, cell: number | null): void {
    if (this.cannonRing) {
      this.scene.remove(this.cannonRing);
      this.cannonRing.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).dispose();
      });
      this.cannonRing = null;
    }
    if (!city || cell === null || cell < 0) return;
    const { x, y } = cellCoords(city, cell);
    const spot = cellToWorld(city, x, y);
    const rot = cityBuildingRot(city, cell);
    const yaw = rot !== null ? cityRotYaw(rot) : 0;
    const aimX = spot.x + Math.sin(yaw) * 4.5;
    const aimZ = spot.z + Math.cos(yaw) * 4.5;
    const radius = SNOW_CANNON_RADIUS_WORLD;
    const seg = 96;
    const rings = 12;
    const at = (r: number, i: number): number[] => {
      const a = (i / seg) * Math.PI * 2;
      const wx = aimX + Math.cos(a) * r;
      const wz = aimZ + Math.sin(a) * r;
      return [wx, sampleLiveTerrainHeight(city, wx, wz) + 0.8, wz];
    };
    const positions: number[] = [...at(0, 0)];
    const indices: number[] = [];
    for (let k = 1; k <= rings; k += 1) {
      for (let i = 0; i < seg; i += 1) positions.push(...at((radius * k) / rings, i));
    }
    for (let i = 0; i < seg; i += 1) indices.push(0, 1 + i, 1 + ((i + 1) % seg));
    for (let k = 1; k < rings; k += 1) {
      const inner = 1 + (k - 1) * seg;
      const outer = 1 + k * seg;
      for (let i = 0; i < seg; i += 1) {
        const j = (i + 1) % seg;
        indices.push(inner + i, outer + i, outer + j, inner + i, outer + j, inner + j);
      }
    }
    const group = new THREE.Group();
    const material = (color: number, opacity: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    fillGeo.setIndex(indices);
    const add = (geo: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial, order: number): void => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      group.add(mesh);
    };
    add(fillGeo, material(0x1f8fd0, 0.34), 1000);
    const band = (r0: number, r1: number): THREE.BufferGeometry => {
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i < seg; i += 1) {
        pos.push(...at(r0, i), ...at(r1, i));
        const j = (i + 1) % seg;
        idx.push(i * 2, i * 2 + 1, j * 2 + 1, i * 2, j * 2 + 1, j * 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      return geo;
    };
    add(band(radius - 4.2, radius + 1.2), material(0x382d36, 0.95), 1001);
    add(band(radius - 3.0, radius), material(0xf5b83a, 1), 1002);
    group.name = "snow-cannon-radius";
    this.cannonRing = group;
    this.scene.add(group);
  }

  setSkiLiftPreview(
    city: CityState,
    valleyCell: number | null,
    summitCell: number | null,
    valid: boolean,
    model = 0,
    moving: "valley" | "summit" | null = null,
    nodes?: readonly number[] | null,
  ): void {
    this.skiResort.setPreview(city, valleyCell, summitCell, valid, model, moving, nodes);
  }

  setLocks(city: CityState, cells: number[]): void {
    cells.forEach((index, slot) => {
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      const surface = cellSurface(city, index);
      this.putEuler(this.locks, slot, world.x, surface.elev + 0.24, world.z, CELL_SIZE * 0.95, 1, CELL_SIZE * 0.95, surface.rx, 0, surface.rz, 0xff9a3c);
    });
    this.finish(this.locks, cells.length);
  }

  /** 0.140: long-press move — the lifted building's old cell pulses, a wobbling block shows the drop spot. */
  private moveFx: { from: THREE.Mesh; to: THREE.Mesh } | null = null;
  /** 0.201: Translucent 3D building ghost + ground rim + facing arrow for pending build previews (mobile & desktop). */
  private buildGhostGroup: THREE.Group | null = null;
  private buildGhostMesh: THREE.Mesh | null = null;
  private buildGhostBuried: THREE.Mesh | null = null;
  private buildGhostLot: THREE.Mesh | null = null;
  private buildGhostMat: THREE.MeshStandardMaterial | null = null;
  private buildGhostRimMat: THREE.MeshBasicMaterial | null = null;
  private buildGhostArrowMat: THREE.MeshBasicMaterial | null = null;
  private buildGhostArrow: THREE.Group | null = null;
  private buildGhostRim: THREE.Group | null = null;
  private buildGhostKey = "";
  private peerGhostMesh: THREE.InstancedMesh | null = null;
  private moveOn = false;
  /** 0.140: teammates' build ghosts, translucent pads in their slot colour. */
  setPeerGhosts(city: CityState, list: { cells: number[]; color: number }[]): void {
    const cap = 160;
    if (!this.peerGhostMesh) {
      if (list.length === 0) return;
      this.peerGhostMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }),
        cap,
      );
      this.peerGhostMesh.renderOrder = 11;
      this.peerGhostMesh.frustumCulled = false;
      this.scene.add(this.peerGhostMesh);
    }
    const mesh = this.peerGhostMesh;
    const matrix = this.peerGhostMat;
    const color = this.peerGhostColor;
    const size = city.width * city.height;
    let count = 0;
    for (const ghost of list) {
      color.setHex(ghost.color);
      for (const index of ghost.cells) {
        if (count >= cap) break;
        if (index < 0 || index >= size) continue;
        const { x, y } = cellCoords(city, index);
        const world = cellToWorld(city, x, y);
        matrix.makeScale(CELL_SIZE * 0.9, 0.5, CELL_SIZE * 0.9);
        matrix.setPosition(world.x, cellSurface(city, index).elev + 0.3, world.z);
        mesh.setMatrixAt(count, matrix);
        mesh.setColorAt(count, color);
        count += 1;
      }
    }
    mesh.visible = count > 0;
    finishInstances(mesh, count);
  }

  setMoveGhost(city: CityState, from: number, to: number, ok: boolean, height = 6): void {
    if (from < 0) {
      this.moveOn = false;
      if (this.moveFx) this.moveFx.from.visible = this.moveFx.to.visible = false;
      return;
    }
    if (!this.moveFx) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(CELL_SIZE * 0.42, CELL_SIZE * 0.52, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.95, depthWrite: false }),
      );
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(CELL_SIZE * 0.72, 1, CELL_SIZE * 0.72).translate(0, 0.5, 0),
        new THREE.MeshBasicMaterial({ color: 0x7cd67c, transparent: true, opacity: 0.5, depthWrite: false }),
      );
      ring.renderOrder = block.renderOrder = 30;
      this.scene.add(ring, block);
      this.moveFx = { from: ring, to: block };
    }
    this.moveOn = true;
    const put = (mesh: THREE.Object3D, index: number, lift: number) => {
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      mesh.position.set(world.x, cellSurface(city, index).elev + lift, world.z);
    };
    put(this.moveFx.from, from, 0.35);
    this.moveFx.from.visible = true;
    this.moveFx.to.visible = to >= 0 && to !== from;
    if (to >= 0) {
      put(this.moveFx.to, to, 0.4);
      this.moveFx.to.scale.set(1, Math.max(1.5, height), 1);
      (this.moveFx.to.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0x7cd67c : 0xe8604c);
    }
  }

  private wobbleMove(): void {
    if (!this.moveOn || !this.moveFx) return;
    const t = performance.now() / 1000;
    const k = 1 + Math.sin(t * 8) * 0.07;
    this.moveFx.from.scale.set(k, 1, k);
    this.moveFx.from.rotation.y = Math.sin(t * 22) * 0.07;
    this.moveFx.to.rotation.z = Math.sin(t * 22) * 0.05;
    this.moveFx.to.rotation.x = Math.cos(t * 19) * 0.04;
  }

  setHover(city: CityState, index: number | null, color = 0xf3e2b0): void {
    if (index === null) {
      this.hover.visible = false;
      return;
    }
    const { x, y } = cellCoords(city, index);
    const world = cellToWorld(city, x, y);
    this.hover.visible = true;
    (this.hover.material as THREE.LineBasicMaterial).color.setHex(color);
    this.hover.position.set(world.x, cellSurface(city, index).elev + 0.3, world.z);
  }

  update(dt: number, target: THREE.Vector3): void {
    // Cars, walkers, birds and lamps all ask for the ground: compute every corner once per frame.
    if (this.shown) withStillTerrain(this.shown, () => this.updateScene(dt, target));
    else this.updateScene(dt, target);
  }

  private updateScene(dt: number, target: THREE.Vector3): void {
    this.focus.copy(target);
    this.wobbleMove();
    const tick = this.shown?.tick ?? 0;
    setCalendar(this.shown?.progress?.season, snowyBiome(this.shown?.gen?.biome));
    const climate = viewClimate(tick);
    this.applyClimate(climate, target, dt);
    this.updateSeason(dt, tick, climate, target);
    const flashed = this.storm.flash;
    this.storm.update(dt, this.skyExtra === "storm", tick, target, this.camPos);
    if (flashed > 0 || this.storm.flash > 0) this.renderer.toneMappingExposure = this.dayExposure * (1 + this.storm.flash * 0.85);
    if (this.shown) this.gardens.update(dt, this.shown, this.camPos, performance.now());
    if (this.shown) this.fests.show(this.shown);
    this.fests.update(dt, this.atmosphere.skyMaterial.uniforms.uNight.value as number, tick, this.camPos);
    this.frameDt = dt;
    this.seaTime += dt;
    const stormWind = this.stormState?.wind ?? 1;
    this.stormWindClock += dt * (stormWind > 1.05 ? 1 + (stormWind - 1) * 1.45 : 1);
    this.cityWind.value = this.stormWindClock;
    this.atmosphere.skyMaterial.uniforms.uTime.value = this.seaTime % 9000;
    this.glow.uniforms.uCloudShade.value.set(this.seaTime * 2.8, this.seaTime * 1.5, this.cloudDark);
    if (this.shown) {
      this.wind.update(dt, this.shown, this.showWind);
      const blow = this.wind.uniforms;
      if (this.stormState && this.stormState.wind > 1.05) {
        blow.uWindPower.value = Math.max(blow.uWindPower.value, 0.72 * this.stormState.wind);
      }
      waterWind.x = blow.uWindDir.value.x;
      waterWind.z = blow.uWindDir.value.y;
      waterWind.power = blow.uWindPower.value;
      this.powerLayer.update(dt, this.shown, this.seaTime, this.showPower || this.powerFocus >= 0, this.powerFocus);
      this.windowNight.value = this.windowLight * PowerLayer.flicker(this.shown, this.seaTime);
    }
    this.fountains.update(this.seaTime, this.renderer.domElement.height || 800);
    this.seaMaterial.uniforms.uTime.value = this.seaTime;
    this.grassWindTime.value = this.seaTime;
    this.badgeTime += dt;
    const bob = Math.sin(this.badgeTime * 2.4) * 0.35;
    // Walking at eye height: the floating help badges would be giant discs in the face, so they shrink to nothing.
    const bk = this.walking ? 0 : 1;
    const pulse = 1 + Math.sin(this.badgeTime * 4.2) * 0.12;
    // 0.138.1: up close the world-sized badges filled half the phone screen — scale them with the distance.
    const near = (sprite: THREE.Sprite): number => Math.min(1, Math.max(0.3, sprite.position.distanceTo(this.camPos) / 80));
    for (const sprite of this.idleBadges) {
      if (!sprite.visible) continue;
      sprite.position.y = Number(sprite.userData.baseY) + bob;
      sprite.scale.setScalar(4.8 * bk * near(sprite));
    }
    for (const sprite of this.jobBadges) {
      if (!sprite.visible) continue;
      sprite.position.y = Number(sprite.userData.baseY) + bob * 0.7;
      sprite.scale.setScalar(4.6 * bk * near(sprite));
    }
    for (const sprite of this.utilityBadges) {
      if (!sprite.visible) continue;
      sprite.position.y = Number(sprite.userData.baseY) + bob;
      sprite.scale.setScalar((Number(sprite.userData.scale) || 5.4) * pulse * bk * near(sprite));
    }
    for (const sprite of this.powerOutBadges) {
      if (!sprite.visible) continue;
      sprite.position.y = Number(sprite.userData.baseY) + bob;
      sprite.scale.setScalar((Number(sprite.userData.scale) || 8.2) * pulse * bk * near(sprite));
    }
    for (const sprite of this.waterOutBadges) {
      if (!sprite.visible) continue;
      sprite.position.y = Number(sprite.userData.baseY) + bob;
      sprite.scale.setScalar((Number(sprite.userData.scale) || 8.2) * pulse * bk * near(sprite));
    }
    if (this.birthSlots.length > 0 || this.rising.size > 0) this.animateBirths();
    this.flightTime += dt;
    if (this.flights.length > 0) this.paintPlanes();
    const nightAmt = nightAmount(climate.hour);
    this.lastNightAmt = nightAmt;
    if (this.boats.length > 0) this.paintBoats(dt);
    if (this.offshore.length > 0) this.paintOffshoreSails();
    const dayAmt = 1 - nightAmt;
    if (this.shown) this.trains.show(this.shown, performance.now());
    this.trains.setNight(nightAmt);
    this.trains.update();
    // 0.170: On low/mobile, throttle secondary ambient/background animations to every 2nd frame (2× dt keeps speed identical).
    this.animTick += 1;
    const low = this.quality.level === "low";
    const bgStep = !low || (this.animTick & 1) === 0;
    const bgDt = low ? dt * 2 : dt;
    if (bgStep) {
      // 0.137: smoke and birds also on phones (with a small budget, see syncAmbient).
      this.ambient.paint(this.flightTime, dayAmt, true, true, climate.weather === "rain");
    }
    if (this.shown) {
      if (bgStep) {
        this.backyardLife.sync(this.shown);
        this.backyardLife.update(bgDt);
        this.farmWorkers.sync(this.shown);
        this.farmWorkers.update(bgDt);
      }
      this.lastPoliceStatus = this.incidents.update(this.shown, dt, this.activeParkPoliceCalls);
    }
    if (bgStep) this.lumber.paint(this.flightTime);
    this.trucks.setNight(1 - dayAmt);
    this.trucks.paint(dt, this.flightTime);
    if (this.shown) {
      this.constructionVans.sync(this.shown);
      this.constructionVans.paint(dt);
      this.wildlife.sync(this.shown);
      this.wildlife.paint(dt);
    }
    if (bgStep) this.buildingAnim.paint(this.flightTime, 1 - dayAmt, this.quality.level);
    this.buildFx.update(dt);
    if (this.viewCamera) this.goods.update(dt, this.viewCamera);
    this.hires.update(dt);
    // 0.181: keep drifting clouds through golden hour/dusk; hide only in deep night.
    this.atmosphere.clouds.visible = this.quality.clouds && nightAmt < 0.8;
    // Smooth continuous cloud drift across the diorama sky (wraps seamlessly around the island).
    this.atmosphere.clouds.position.set(0, 0, 0);
    this.atmosphere.clouds.scale.setScalar(1);
    if (this.atmosphere.clouds.visible) layoutClouds(this.atmosphere.clouds, target, this.seaTime, this.walking, this.camPos);
    if (this.shown && bgStep) {
      this.paintCranes();
      this.paintWheels();
    }
    // Both look through the whole island: only when the city moved on, never per frame
    if (this.shown && (this.shown !== this.scanned.city || this.population !== this.scanned.people || this.shown.revision !== this.scanned.revision || this.shown.tick !== this.scanned.tick || (this.shown.terrainDeltas?.rev ?? 0) !== this.scanned.terrain)) {
      this.scanned = { city: this.shown, people: this.population, revision: this.shown.revision, tick: this.shown.tick, terrain: this.shown.terrainDeltas?.rev ?? 0 };
      this.skiResort.sync(this.shown);
      if (this.funpark.sync(this.shown)) this.renderer.shadowMap.needsUpdate = true;
      if (this.skateparks.sync(this.shown)) this.renderer.shadowMap.needsUpdate = true;
      if (this.piers.sync(this.shown)) this.renderer.shadowMap.needsUpdate = true;
      this.surfWaves.sync(this.shown);
      this.jetskis.sync(this.shown, this.surfWaves, this.population);
      this.seaAnimals.sync(this.shown);
      this.waterPeople.sync(this.shown, this.surfWaves, this.population);
    }
    this.skiResort.update(dt, this.shown, 1 - nightAmt * 0.65, nightAmt);
    this.peerFigures.update();
    if (this.shown) {
      const city = this.shown;
      this.peerFigures.walkers((id, at) => this.coast.walk(city, id, at.x, at.y, at.z));
      this.coast.update(this.camPos, this.camPos.distanceTo(target), nightAmt, this.quality.level === "low");
    }
    this.surfWaves.update(dt, {
      deep: this.seaMaterial.uniforms.uDeep.value,
      mid: this.seaMaterial.uniforms.uMid.value,
      shallow: this.seaMaterial.uniforms.uShallow.value,
      lagoon: this.seaMaterial.uniforms.uLagoon.value,
      night: this.seaMaterial.uniforms.uNight.value,
      sunDir: this.seaMaterial.uniforms.uSunDir.value,
      time: this.seaTime,
      camera: this.viewCamera ?? undefined,
    });
    this.surfForecast.update(dt, this.surfWaves.sims, this.surfWaves.sea, this.surfWaves.place, this.viewCamera ?? undefined);
    this.waterPeople.update(dt, nightAmt, this.viewCamera ?? undefined);
    if (this.shown) this.boatRoutes.show(this.shown);
    const npcBoat = this.waterPeople.group.visible ? this.waterPeople.wake?.state : null;
    this.boatRoutes.update(dt, this.camPos, target, npcBoat ? [...this.wakeBoats, npcBoat] : this.wakeBoats);
    if (this.shown) this.skateparks.update(dt, this.shown, this.viewCamera ?? null);
    this.piers.step(dt, this.isNight);
    this.jetskis.others = this.waterPeople.places;
    this.jetskis.update(dt, this.surfWaves, this.boatSpots, nightAmt, this.viewCamera ?? undefined);
    this.riders.length = 0;
    if (this.jetskis.avoid) this.riders.push(this.jetskis.avoid);
    if (this.friendBoat) this.riders.push(this.friendBoat);
    this.peerFigures.onWater(this.riders);
    this.seaAnimals.update(dt, this.camPos, this.riders, nightAmt, this.quality.level === "low");
    this.updateRain(dt, target, climate);
    const stormVisible = Boolean(this.stormState && (this.stormState.phase !== "idle" || this.stormState.intensity > 0.01 || this.stormState.flood > 0.01 || this.stormState.strikes.length > 0)) || this.stormDamaged.length > 0 || this.stormWorkers.length > 0;
    if (stormVisible && this.stormState) {
      this.stormFx.group.visible = true;
      this.stormFx.update(dt, this.stormState, this.shown, target, this.wind.uniforms.uWindDir.value, this.stormDikeKind, this.stormDamaged, this.stormWorkers);
      this.surfWaves.setStormBoost(this.stormState.stormWaveBoost);
    } else {
      this.stormFx.group.visible = false;
      this.surfWaves.setStormBoost(1);
    }
    if (this.shown) this.terrainChunks.paintSnow(this.shown);
    this.doLater();
    const jam = 0.45 + (1 - this.streetActivity) * 0.7;
    if (this.shown) this.refreshDestinations(this.shown);
    this.planBudget = 24;
    const pace = jam * this.rainyPace;
    // Refresh world positions before collision checks.
    for (const walker of this.walkers) this.placeCar(walker);
    for (const ped of this.pedestrians) {
      if (ped.with === undefined && !ped.visit && (!ped.waypoints || ped.waypoints.length === 0)) this.placePed(ped);
    }
    // 0.137: parking search (small towns don't search yet).
    this.parking.step(dt, this.walkers, target, this.walkers.length >= 4 && this.population >= 60);
    this.carNear.fill(this.walkers, CAR_SIGHT);
    this.pedNear.fill(this.pedestrians, PED_GAP + 1.5);
    const roadList = this.roadList;
    for (const walker of this.walkers) {
      if (this.parking.isParked(walker.id)) { walker.stuck = 0; continue; }
      if (this.edgeGone(walker.from, walker.to)) {
        this.rehome(walker, roadList);
        walker.prev = undefined;
        walker.next = undefined;
        walker.route = undefined;
        walker.goal = undefined;
        walker.stuck = 0;
      }
      // Stuck detector: no movement for a while (jammed, boxed in, frozen) -> reroute, then respawn.
      const movedC = walker.px === undefined ? 99 : Math.hypot(walker.x - walker.px, walker.z - (walker.pz ?? 0));
      walker.px = walker.x;
      walker.pz = walker.z;
      walker.stuck = movedC < 0.01 ? (walker.stuck ?? 0) + dt : 0;
      if (walker.stuck > 20) {
        // 0.209.1: never teleport a car that is still on a valid road (looked like a mid-street despawn).
        if (this.edgeGone(walker.from, walker.to)) this.rehome(walker, roadList);
        else {
          const links = this.graph.get(walker.to) ?? [];
          if (links.includes(walker.from)) {
            this.turnCar(walker);
          }
        }
        walker.route = undefined;
        if (!walker.leaving) walker.goal = undefined;
        walker.stuck = 0;
      }
      if (walker.next === undefined && walker.t > HALT - 0.18) walker.next = this.nextOnRoute(walker, false) ?? undefined;
      const wish = walker.speed * pace * CELL_SIZE * (this.carTurning(walker, 0.12) ? CORNER_SPEED : 1);
      walker.wish = wish;
      walker.going = driveSpeed(walker.going ?? wish, wish, this.carRoom(walker), dt);
      if (walker.going < 0.02) continue;
      const near = (cell: number | undefined): { x: number; z: number } | null => (cell === undefined ? null : this.point(cell));
      const before = walker.t < TURN ? near(walker.prev) : null;
      const length = laneLength(this.point(walker.from), this.point(walker.to), walker.t, before && { x: before.x, z: before.z }, near(walker.next));
      walker.t += (dt * walker.going) / length;
      if (walker.t >= 1) this.advance(walker);
      this.placeCar(walker);
      this.advanceWheelSpin(walker);
    }
    if (this.walkers.some((walker) => walker.leaving)) {
      this.walkers = this.walkers.filter((walker) => !walker.leaving || this.parking.isHeld(walker.id) || !this.carReachedHome(walker));
    }
    let crossing = false;
    for (const ped of this.pedestrians) {
      if (ped.gone) continue;
      if (ped.chatRest !== undefined && ped.chatRest > 0) ped.chatRest -= dt;
      if (this.traveller && this.heedTraveller(ped, dt)) continue;
      if (ped.with !== undefined) {
        const lead = this.pedById.get(ped.with);
        if (lead && !lead.gone && !this.edgeGone(lead.from, lead.to)) {
          this.stepCompanion(ped, lead, dt);
          continue;
        }
        if (lead?.gone) {
          ped.gone = true;
          continue;
        }
        // The other one is off to somewhere else: walk on alone from here.
        ped.with = undefined;
        ped.visit = undefined;
        ped.waypoints = [this.edgePoint(ped)];
      }
      if (ped.crossing) crossing = true;
      if (this.edgeGone(ped.from, ped.to)) {
        ped.visit = undefined;
        ped.target = undefined;
        this.rehome(ped, roadList);
        ped.route = undefined;
        ped.goal = undefined;
        ped.waypoints = undefined;
        ped.prevFrom = undefined;
        ped.vx = undefined;
        ped.vz = undefined;
        ped.stuck = 0;
        this.placePed(ped);
      }
      if (ped.visit?.stage === "stay") {
        ped.pace = 0;
        ped.stuck = 0;
        ped.visit.secs -= dt;
        if (!ped.visit.hidden) {
          // In the park: look around in there.
          const look = Math.atan2(ped.visit.door.x, ped.visit.door.z) + Math.sin(this.flightTime * 0.5 + ped.visit.shift * 3) * 0.7;
          const old = ped.moveYaw ?? look;
          ped.moveYaw = old + Math.atan2(Math.sin(look - old), Math.cos(look - old)) * Math.min(1, dt * 2.5);
        }
        if (ped.visit.secs <= 0) this.leaveVisit(ped);
        continue;
      }
      if (ped.wait !== undefined && ped.wait > 0) {
        ped.wait -= dt;
        if (ped.wait <= 0) {
          ped.chat = undefined;
          ped.waitYaw = undefined;
          ped.mood = undefined;
        } else if (ped.mood !== undefined && this.traveller) ped.waitYaw = Math.atan2(this.traveller.x - ped.x, this.traveller.z - ped.z);
        ped.pace = Math.max(0, (ped.pace ?? 0) - dt * 5.5);
        ped.stuck = 0;
        ped.px = ped.x;
        ped.pz = ped.z;
        continue;
      }
      const movedP = ped.px === undefined ? 99 : Math.hypot(ped.x - ped.px, ped.z - (ped.pz ?? 0));
      ped.px = ped.x;
      ped.pz = ped.z;
      ped.stuck = movedP < 0.004 ? (ped.stuck ?? 0) + dt : 0;
      if (ped.stuck > 12) {
        // Hemmed in for good: squeeze through instead of jumping somewhere else.
        ped.squeeze = 2.5;
        ped.stuck = 0;
      } else if (ped.stuck > 6) {
        // Crowd in front: pick a new reachable destination instead of waiting forever.
        ped.route = undefined;
        ped.goal = undefined;
      }
      this.stepPedestrian(ped, dt);
    }
    this.pedCrossing = crossing;
    const level = this.quality.level;
    const evacKeep = Math.max(0, 1 - (this.stormState?.evacuation ?? 0) * 1.15);
    this.streetCrowd.update(dt, this.focus, level === "low" ? 62 : 85, Math.min(1, 0.1 + this.bustle) * (this.rainyWalk ? 0.5 : 1) * Math.min(1, 0.2 + this.population / 500) * evacKeep, level === "low" ? 34 : level === "medium" ? 60 : 90, this.rainyWalk, this.linksOf);
    this.paintCars();
    this.paintPedestrians();
    this.trafficLines.update(dt, this.showTraffic, `${this.graphVersion}|${this.groundStamp}`, this.lineRoads, this.movingCars(), this.viewCamera ? this.viewCamera.position.distanceTo(target) : 100);
  }

  /** Parked cars are not in anybody's way. */
  private movingCars(): readonly Walker[] {
    if (!this.showTraffic) return [];
    return this.walkers.filter((walker) => !this.parking.isParked(walker.id));
  }

  /** 0.139: extra layers (Forschungsboote) live in the city scene. */
  /** Current night factor (0 = full day, 1 = deep night), including Dev-Menü preview hour. */
  currentNight(): number {
    return this.lastNightAmt;
  }

  /** Graphics chip as far as the browser tells. */
  gpuName(): string {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  }

  getScene(): THREE.Scene {
    return this.scene;
  }

  get nightNow(): number {
    return this.lastNightAmt;
  }

  get stage(): THREE.Object3D {
    return this.scene;
  }

  attach(object: THREE.Object3D): void {
    this.scene.add(object);
  }

  /** Camera of the last frame, for level of detail. */
  private viewCamera: THREE.Camera | null = null;

  private compiling = 0;
  private drawn = false;

  /** Behind the splash: let the driver build all shaders side by side instead of waiting for one after the other. */
  private shadersReady(camera: THREE.Camera): boolean {
    if (this.drawn) return true;
    const now = performance.now();
    if (this.compiling === 0) {
      this.compiling = now;
      this.fx.compile(this.scene, camera);
      return false;
    }
    const programs = (this.renderer.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
    this.drawn = now - this.compiling > 4000 || programs.every((program) => program.isReady?.() ?? true);
    return this.drawn;
  }

  /** `must`: draw even while shaders are still being built (pictures for the city cards). */
  render(camera: THREE.Camera, must = false): void {
    this.ambient.eye.copy(camera.position);
    this.peerFigures.eye.copy(camera.position);
    if (!must && !this.shadersReady(camera)) return;
    this.viewCamera = camera;
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldQuaternion(this.camTurn);
    const started = performance.now();
    this.adaptResolution(started);
    this.renderer.info.reset();
    this.frameIndex += 1;
    if (this.quality.shadows) this.refreshShadows(started);
    this.faceSmileys(camera);
    const low = this.quality.level === "low";
    // A person of twenty pixels needs no fingers, a wheel of five no spokes
    const perMetre = ((camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]! * this.renderer.domElement.height) / 2 / Math.max(1, camera.position.distanceTo(this.focus));
    this.farPeople.step(this.peopleByKey.values(), perMetre < 13);
    this.farWheels.step(this.wheelMeshes(), perMetre < 13);
    this.natureLod?.update(camera, this.renderer.domElement.height, { fullPx: low ? 34 : 26, minPx: low ? 1.3 : 0.7, cells: low ? 4 : 5 }, this.quality.shadows ? 24 : 2);
    if (this.guestLod) {
      this.guests.length = 0;
      this.skiResort.guests(this.guests);
      this.jetskis.guests(this.guests);
      this.backyardLife.guests(this.guests);
      this.farmWorkers.guests(this.guests);
      this.guestLod.track(this.guests);
      this.guestLod.update(camera, this.renderer.domElement.height, { fullPx: low ? 60 : 48, minPx: 0.8, cells: low ? 26 : 32 }, this.quality.shadows ? 6 : 1);
    }
    const near = camera.position.distanceTo(this.focus);
    if (near < 130) this.treeFade.value.set(near * 0.42, near * 0.68);
    else this.treeFade.value.set(0, 0);
    // 0.166: Subtle atmospheric distance haze that softens the far horizon without washing out near/mid city.
    const foggy = this.skyExtra === "fog";
    this.farIsles.update(foggy || this.skyExtra === "storm", this.atmosphere.skyMaterial.uniforms.uHorizon.value as THREE.Color, this.atmosphere.skyMaterial.uniforms.uNight.value as number, near, this.peerFigures.nameless);
    this.fog.near = foggy ? (near < 40 ? 4 : near * 0.55) : Math.max(210, near * 1.48);
    this.fog.far = foggy ? Math.max(100, near * 2.3) : Math.max(780, near * 3.85);
    // 0.303.48: heavy storm pulls the fog in so the ground looks grey and gloomy even close up.
    const stormFog = (this.stormState?.intensity ?? 0) * (1 - (this.atmosphere.skyMaterial.uniforms.uNight.value as number));
    if (!foggy && stormFog > 0.02) {
      const a = Math.min(1, stormFog);
      this.fog.near = THREE.MathUtils.lerp(this.fog.near, Math.min(this.fog.near, 6), a);
      this.fog.far = THREE.MathUtils.lerp(this.fog.far, Math.min(this.fog.far, Math.max(170, near * 1.7)), a);
    }
    if (this.fx.render(this.scene, camera, { focus: this.focus, sun: this.sun, haze: this.atmosphere.skyMaterial.uniforms.uHorizon.value as THREE.Color, hazeRange: foggy ? [near < 40 ? 3 : near * 0.6, Math.max(85, near * 2.5)] : [1.8, 7], hazeWorld: foggy, skyHaze: foggy ? 0.88 : this.skyExtra === "storm" ? 0.45 * (this.stormState ? Math.min(1, this.stormState.intensity * 1.6) : 1) : 0, hazeAmount: (foggy ? 1.15 : 0.42) * (1 - 0.7 * (this.atmosphere.skyMaterial.uniforms.uNight.value as number)) })) {
      // stylised frame done
    } else if (this.composer && this.renderPass) {
      this.renderPass.camera = camera;
      this.composer.render();
    } else this.renderer.render(this.scene, camera);
    this.lastFrameMs = performance.now() - started;
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  /** The big figures that mark the others on the map are only for the view from above: next to them one would meet giants. */
  set pins(on: boolean) { for (const mark of this.peerMarks) mark.visible = on && mark.userData.there === true; }

  /** One of four pictures around a point (south, east, north, west), side by side into `into`. */
  lookAround(at: THREE.Vector3, side: number, into: HTMLCanvasElement): void {
    const src = this.renderer.domElement;
    const small = Math.min(src.width, src.height);
    const cam = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(src.height / small)), src.width / src.height, 5.2, 6000);
    cam.position.copy(at);
    cam.lookAt(at.x + Math.sin(side * Math.PI / 2), at.y, at.z + Math.cos(side * Math.PI / 2));
    cam.updateMatrixWorld();
    const before = this.viewCamera;
    const size = into.height;
    this.render(cam, true);
    into.getContext("2d")!.drawImage(src, (src.width - small) / 2, (src.height - small) / 2, small, small, side * size, 0, size, size);
    this.viewCamera = before;
  }

  /** A photo of an animal at its best moment in the next seconds, with a camera of its own. */
  photographAnimal(kind: SeaAnimalKind, group: number): HTMLCanvasElement | null {
    const view = this.viewCamera;
    const best = this.seaAnimals.moment(kind, group, this.camPos);
    if (!best || !view) return null;
    const { place, at } = best;
    const [far, up, aim] = kind === "whale" ? [27, 5, 0.6] : kind === "manatee" ? [6.5, 3.4, -0.2] : [9.5, 1.7, 0.7];
    const cam = new THREE.PerspectiveCamera(42, 3 / 2, 0.3, 4000);
    // From the side, with the sun behind the photographer
    const side = place.yaw + Math.PI / 2 + (Math.sin(place.yaw + Math.PI / 2) * this.sun.position.x + Math.cos(place.yaw + Math.PI / 2) * this.sun.position.z < 0 ? Math.PI : 0) + 0.3;
    const water = place.y - place.up;
    cam.position.set(place.x + Math.sin(side) * far, water + up, place.z + Math.cos(side) * far);
    cam.lookAt(place.x, water + (kind === "manatee" ? aim : Math.max(aim, place.up * 0.7)), place.z);
    cam.updateMatrixWorld();
    this.seaAnimals.update(0, cam.position, this.riders, this.lastNightAmt, false, at);
    this.render(cam, true);
    const src = this.renderer.domElement;
    const shot = document.createElement("canvas");
    shot.width = 720;
    shot.height = 480;
    // The picture on screen has another shape: the middle of it, not squeezed
    const w = Math.min(src.width, src.height * (cam.aspect));
    const ctx = shot.getContext("2d");
    ctx?.drawImage(src, (src.width - w) / 2, (src.height - w / cam.aspect) / 2, w, w / cam.aspect, 0, 0, 720, 480);
    this.seaAnimals.update(0, this.camPos, this.riders, this.lastNightAmt, this.quality.level === "low");
    this.render(view, true);
    return ctx ? shot : null;
  }

  /** Small JPEG of the current view for lobby city cards. Keep under ~48 kB. */
  captureThumb(camera: THREE.Camera, width = 480, height = 300): string | null {
    if (!this.shown) return null;
    try {
      this.render(camera, true);
      const src = this.renderer.domElement;
      if (!src || src.width < 2 || src.height < 2) return null;
      const dst = document.createElement("canvas");
      dst.width = width;
      dst.height = height;
      const ctx = dst.getContext("2d");
      if (!ctx) return null;
      const scale = Math.max(width / src.width, height / src.height);
      const dw = src.width * scale;
      const dh = src.height * scale;
      ctx.fillStyle = "#161c12";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, (width - dw) / 2, (height - dh) / 2, dw, dh);
      let url = "";
      for (const quality of [0.66, 0.5, 0.36, 0.22]) if ((url = dst.toDataURL("image/jpeg", quality)).length <= 47_000) break;
      if (!url.startsWith("data:image/jpeg") || url.length > 48_000) return null;
      return url;
    } catch {
      return null;
    }
  }

  private roadsChanged(city: CityState): boolean {
    let hash = 2166136261;
    for (let index = 0; index < city.roads.length; index += 1) {
      hash ^= city.roads[index];
      hash = Math.imul(hash, 16777619);
    }
    const stamp = `${hash}`;
    if (stamp === this.roadStamp) return false;
    this.roadStamp = stamp;
    return true;
  }

  private rebuildGraph(city: CityState): void {
    this.graph.clear();
    const count = city.width * city.height;
    for (let index = 0; index < count; index += 1) {
      if (!isRoad(city, index)) continue;
      const { x, y } = cellCoords(city, index);
      const links: number[] = [];
      for (const dir of DIRS) {
        if ((city.roads[index] & dir.bit) === 0) continue;
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        links.push(ny * city.width + nx);
      }
      this.graph.set(index, links);
    }
    this.roadList = [...this.graph.keys()];
    this.graphVersion += 1;
    this.routeCache.clear();
    this.roadComp.clear();
    let comp = 0;
    for (const start of this.graph.keys()) {
      if (this.roadComp.has(start)) continue;
      const queue = [start];
      this.roadComp.set(start, comp);
      while (queue.length > 0) {
        const at = queue.pop()!;
        for (const next of this.graph.get(at) ?? []) {
          if (this.roadComp.has(next) || !this.graph.has(next)) continue;
          this.roadComp.set(next, comp);
          queue.push(next);
        }
      }
      comp += 1;
    }
    this.destStamp = "";
  }

  /** 0.141.1: road cells next to a home, workplace, shop, park or service building. */
  private refreshDestinations(city: CityState): void {
    const now = performance.now();
    if (this.destStamp !== "" && now - this.destCheckedAt < 1000) return;
    this.destCheckedAt = now;
    let hash = 2166136261;
    const n = city.width * city.height;
    for (let i = 0; i < n; i += 1) {
      hash ^= city.zones[i]! * 7 + city.levels[i]! * 131 + city.services[i]! * 17;
      hash = Math.imul(hash, 16777619);
    }
    const stamp = String(hash >>> 0) + ":" + this.graphVersion;
    if (stamp === this.destStamp) return;
    this.destStamp = stamp;
    this.destCells = [];
    this.destSet = new Set<number>();
    const places = this.pedPlaces;
    for (const list of Object.values(places)) list.length = 0;
    for (const road of this.graph.keys()) {
      const { x, y } = cellCoords(city, road);
      let dest = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        const c = ny * city.width + nx;
        const zone = city.zones[c]!;
        const built = city.levels[c]! > 0 && (zone === Zone.Residential || zone === Zone.Commercial || zone === Zone.Industrial || zone === Zone.Farm);
        const kind = city.services[c]!;
        const service = kind !== ServiceKind.None && kind !== ServiceKind.Lamp;
        if (built && zone === Zone.Commercial) places.shop.push({ road, cell: c });
        else if (built && zone === Zone.Residential) places.home.push({ road, cell: c });
        else if (kind === ServiceKind.Park) places.park.push({ road, cell: c });
        else if (kind === ServiceKind.School) places.school.push({ road, cell: c });
        if (built || service) dest = true;
      }
      if (dest) {
        this.destCells.push(road);
        this.destSet.add(road);
      }
    }
  }

  /** Shortest road path from -> to (without from), cached per road version. */
  private roadPath(from: number, to: number, cars = false): number[] | null {
    if (from === to) return [];
    const city = this.shown;
    if (cars && city && (isDirt(city, from) || isDirt(city, to))) return null;
    const key = `${cars ? "c" : "w"}${from}>${to}`;
    const cached = this.routeCache.get(key);
    if (cached !== undefined) return cached;
    let result: number[] | null = null;
    if (this.graph.has(from) && this.graph.has(to)) {
      const prev = new Map<number, number>();
      const queue = [from];
      prev.set(from, -1);
      for (let qi = 0; qi < queue.length; qi += 1) {
        const at = queue[qi]!;
        if (at === to) break;
        for (const next of this.graph.get(at) ?? []) {
          if (prev.has(next)) continue;
          if (cars && city && isDirt(city, next)) continue;
          prev.set(next, at);
          queue.push(next);
        }
      }
      if (prev.has(to)) {
        result = [];
        let at = to;
        while (at !== from) {
          result.push(at);
          at = prev.get(at)!;
        }
        result.reverse();
      }
    }
    if (this.routeCache.size > 600) this.routeCache.clear();
    this.routeCache.set(key, result);
    return result;
  }

  /**
   * Pick a reachable destination road for an agent standing at "at" (coming from "prev").
   * Returns the path to it, or null when nothing sensible is reachable.
   */
  private planTrip(at: number, prev: number, seed: number, minSteps: number): { goal: number; path: number[] } | null {
    const comp = this.roadComp.get(at);
    if (comp === undefined) return null;
    const city = this.shown;
    const carOk = (i: number) => !city || !isDirt(city, i);
    const pool = this.destCells.filter((d) => d !== at && this.roadComp.get(d) === comp && carOk(d));
    const links = (this.graph.get(at) ?? []).filter((l) => this.graph.has(l) && carOk(l));
    if (pool.length === 0) {
      // No destination in this network: at least leave a dead end instead of standing there.
      const fwd = links.filter((l) => l !== prev);
      const pick = fwd.length > 0 ? fwd : links;
      if (pick.length === 0) return null;
      const next = pick[Math.abs(seed) % pick.length]!;
      return { goal: next, path: [next] };
    }
    let fallback: { goal: number; path: number[] } | null = null;
    for (let k = 0; k < Math.min(6, pool.length); k += 1) {
      const goal = pool[Math.abs(seed * 31 + k * 7919 + k * k * 17) % pool.length]!;
      const path = this.roadPath(at, goal, true);
      if (!path || path.length === 0) continue;
      const back = path[0] === prev && links.length > 1;
      if (path.length >= minSteps && !back) return { goal, path };
      if (!back) fallback ??= { goal, path };
      else if (!fallback) {
        // Nobody turns round in the middle of the road: once around the block instead
        for (const first of links) {
          if (first === prev) continue;
          const round = this.roadPath(first, goal, true);
          if (!round || round[0] === at) continue;
          fallback = { goal, path: [first, ...round] };
          break;
        }
        fallback ??= { goal, path };
      }
    }
    return fallback;
  }

  /** Put an agent back on a valid road edge (road removed/moved under it, isolated cell). */
  private rehome(agent: { home: number; from: number; to: number; t: number }, roads: number[]): boolean {
    const city = this.shown;
    if (!city || roads.length === 0) return false;
    const usable = roads.filter((r) => (this.graph.get(r) ?? []).length > 0);
    const pool = usable.length > 0 ? usable : roads;
    const near = nearestRoad(city, this.graph.has(agent.to) ? agent.to : agent.home, pool);
    const links = this.graph.get(near) ?? [];
    agent.from = near;
    agent.to = links[0] ?? near;
    agent.t = 0;
    return links.length > 0;
  }

  /** Residents, park visitors, smoke and birds: replanned on city change or every ~2 in-game hours. */
  private syncAmbient(city: CityState, stamp: string): void {
    const climate = viewClimate(city.tick);
    const bucket = `${Math.floor(city.tick / 50)}:${climate.isNight ? 1 : 0}`;
    const key = `${stamp}:${bucket}`;
    if (key === this.ambientStamp) return;
    // A growing city changes the static stamp nearly every tick; replan at most every 1.5 s then.
    const now = performance.now();
    const sameBucket = this.ambientStamp.endsWith(`:${bucket}`);
    if (sameBucket && now - this.ambientPlannedAt < 1500) return;
    this.ambientStamp = key;
    this.ambientPlannedAt = now;
    const level = this.quality.level;
    const budget =
      level === "low" ? { people: 14, smoke: 28, flocks: 1 }
      : level === "medium" ? { people: 52, smoke: 96, flocks: 3 }
      : { people: 84, smoke: 156, flocks: 5 };
    this.ambient.setPlan(planAmbient(city, (index) => this.heightOf(index), lifeActivity(climate), budget, climate.isNight));
    // 0.137: fountain water in the city parks.
    const spots: { x: number; y: number; z: number }[] = [];
    for (let index = 0; index < city.services.length && spots.length < 24; index += 1) {
      if (city.services[index] !== ServiceKind.Park) continue;
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      spots.push({ x: world.x, y: this.heightOf(index) + 1.68, z: world.z });
    }
    this.fountains.setSpots(spots, level === "low" ? 14 : 26);
  }

  /** Counts for tests / perf probes. */
  lifeStats(): { cars: number; pedestrians: number; residents: number; smoke: number; birds: number; beach: number; buildFx: number } {
    const ambient = this.ambient.stats();
    return { cars: this.walkers.length, pedestrians: this.pedestrians.length, residents: ambient.people, smoke: ambient.smoke, birds: ambient.birds, beach: this.beachCrowd.length, buildFx: this.buildFx.activeCount() };
  }

  private syncCars(city: CityState): void {
    const base = this.quality.level === "low" ? 40 : this.quality.level === "medium" ? 64 : 90;
    // Weak devices keep the old budget; medium/high scale with population.
    const scale = this.quality.level === "low" ? 1 : crowdScale(this.population);
    const roster = streetCars(city, Math.min(130, Math.round(base * scale)));
    const previous = new Map(this.walkers.map((walker) => [walker.id, walker]));
    this.walkers = roster.map((car) => {
      const old = previous.get(car.id);
      if (old) old.leaving = false;
      return old ?? this.spawnCar(city, car);
    });
    // 0.138.1: the street roster rotates every ~10–20 s (family car shifts, duty hours). A parked car
    // stays in its bay until its own timer sends it off, instead of vanishing with the roster.
    // 0.209.1: driving cars that leave the roster keep going and retire only once they reach home.
    const kept = new Map(roster.map((car) => [car.id, car]));
    let roads: number[] | null = null;
    for (const walker of previous.values()) {
      if (kept.has(walker.id)) continue;
      if (this.parking.isHeld(walker.id)) {
        this.walkers.push(walker);
        continue;
      }
      if (!walker.leaving) {
        walker.leaving = true;
        roads ??= [...this.graph.keys()].filter((i) => !isDirt(city, i));
        const home = nearestRoad(city, walker.home, roads);
        walker.goal = home >= 0 ? home : undefined;
        const path = walker.goal !== undefined ? this.roadPath(walker.to, walker.goal, true) : null;
        walker.route = path ? path.slice() : undefined;
      }
      if (this.carReachedHome(walker)) continue;
      this.walkers.push(walker);
    }
    for (const walker of this.walkers) {
      const car = kept.get(walker.id);
      if (!car) continue;
      walker.driver = car.driver;
      walker.members = car.members;
      walker.label = car.label;
      walker.surname = car.surname;
      walker.kind = car.kind;
      walker.model = car.model;
      walker.color = car.color;
    }
  }

  private spawnCar(city: CityState, car: StreetCar): Walker {
    const roads = [...this.graph.keys()].filter((i) => !isDirt(city, i));
    const nearest = nearestRoad(city, car.home, roads);
    const links = (this.graph.get(nearest) ?? []).filter((i) => !isDirt(city, i));
    const to = links[0] ?? nearest;
    let t = (hashCode(car.id) % 100) / 100;
    // Spread out if someone already sits on this edge.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const hit = this.walkers.some((other) => other.from === nearest && other.to === to && Math.abs(other.t - t) < 0.22);
      if (!hit) break;
      t = (t + 0.17) % 1;
    }
    return {
      id: car.id,
      home: car.home,
      surname: car.surname,
      driver: car.driver,
      members: car.members,
      label: car.label,
      kind: car.kind,
      from: nearest,
      to,
      t,
      speed: 0.8 + (hashCode(car.id) % 40) / 100,
      color: car.color,
      x: 0,
      z: 0,
    };
  }

  pickWildAnimal(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, aspect = 1): WildAnimalState | null {
    return this.wildlife.pickWildAnimal(camera, ndcX, ndcY, isTouch, aspect);
  }

  setSelectedWildAnimal(id: number | null): void {
    this.wildlife.setSelected(id);
  }

  wildAnimalWorldPos(id: number): { x: number; y: number; z: number } | null {
    return this.wildlife.wildAnimalWorldPos(id);
  }

  pickTruck(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false): LogisticsTruck | null {
    return this.trucks.pickTruck(camera, ndcX, ndcY, isTouch);
  }

  setSelectedTruck(id: number | null): void {
    this.trucks.setSelectedTruck(id);
  }

  truckWorldPos(id: number): { x: number; y: number; z: number } | null {
    return this.trucks.truckWorldPos(id);
  }

  firstTruckScreen(camera: THREE.Camera, width: number, height: number): { x: number; y: number; id: number } | null {
    return this.trucks.firstTruckScreen(camera, width, height);
  }

  /** A grown-up on the pavement close by, in front of whoever looks around. */
  personNear(x: number, z: number, yaw: number, reach: number): { id: string; name: string; note: string; x: number; z: number; look: CrowdLook } | null {
    let best: Pedestrian | null = null;
    let least = reach;
    for (const ped of this.pedestrians) {
      if (ped.child || ped.leaving || ped.visit?.hidden || ped.crossing || ped.vx === undefined || ped.vz === undefined) continue;
      const [dx, dz] = [ped.vx - x, ped.vz - z];
      const d = Math.hypot(dx, dz);
      const away = d + (d > 0.8 && (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d < 0.35 ? 9 : 0);
      if (away < least) { least = away; best = ped; }
    }
    return best && this.personOf(best);
  }
  private personOf(ped: Pedestrian): { id: string; name: string; note: string; x: number; z: number; look: CrowdLook } {
    return { id: ped.id, name: ped.name, note: ped.activityLabel ?? "Unterwegs", x: ped.vx ?? ped.x, z: ped.vz ?? ped.z, look: this.lookOfPerson(ped.id, ped.name) };
  }
  /** Clothes of a resident, on the street or not. */
  lookOfPerson(id: string, name: string): CrowdLook { return civilianLook(civilianVariantFor(seedForName(hashCode(id), name, false), false)); }
  /** Stands still and looks at the player for that long. False = not there any more. */
  /** Stands on the talk card right now, so not on the street as well. */
  talkingTo: string | null = null;

  holdPerson(id: string, seconds: number, x: number, z: number): { x: number; z: number } | null {
    const ped = this.pedestrians.find((one) => one.id === id);
    if (!ped || ped.visit?.hidden) return null;
    // Whoever walks along with somebody follows them: that one waits as well
    const lead = ped.with === undefined ? undefined : this.pedById.get(ped.with);
    if (lead) lead.wait = Math.max(lead.wait ?? 0, seconds);
    ped.wait = seconds;
    ped.waitYaw = Math.atan2(x - ped.x, z - ped.z);
    return { x: ped.vx ?? ped.x, z: ped.vz ?? ped.z };
  }

  firstPedestrianWorld(): { x: number; z: number } | null {
    for (const p of this.pedestrians) {
      if (p.vx !== undefined && p.vz !== undefined) return { x: p.vx, z: p.vz };
    }
    return this.pedestrians[0] ? { x: this.pedestrians[0].x, z: this.pedestrians[0].z } : null;
  }

  truckCount(): number {
    return this.trucks.truckCount();
  }

  /** 0.167: Trigger a city road accident for testing + auto-dispatch police if available. */
  triggerTestAccident(preferNear?: { x: number; z: number }): AccidentTriggerResult | null {
    if (!this.shown) return null;
    const res = this.incidents.triggerTestAccident(this.shown, preferNear);
    this.lastPoliceStatus = this.incidents.policeStatus(this.shown, this.activeParkPoliceCalls);
    return res;
  }

  /** 0.167: Current city police capacity / overload status for feedback board & park police calls. */
  policeStatus(): PoliceIncidentStatus {
    if (this.shown) {
      this.lastPoliceStatus = this.incidents.policeStatus(this.shown, this.activeParkPoliceCalls);
    }
    return this.lastPoliceStatus;
  }

  /** 0.167: Update active police calls from the theme park. */
  setParkPoliceCalls(count: number): void {
    this.activeParkPoliceCalls = Math.max(0, count);
    if (this.shown) {
      this.lastPoliceStatus = this.incidents.policeStatus(this.shown, this.activeParkPoliceCalls);
    }
  }

  /** 0.167 / 0.171: Pick a resident ONLY when the 3D ray hits their figure directly AND no house/building is closer. */
  pickResident(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, aspect = 1): { home: number; name: string; child: boolean; activityLabel: string } | null {
    let candidate: { home: number; name: string; child: boolean; activityLabel: string; distance: number } | null = null;
    const yard = this.backyardLife.pick(camera, ndcX, ndcY, isTouch, aspect);
    if (yard) {
      candidate = {
        home: yard.person.home,
        name: yard.person.name,
        child: yard.person.child,
        activityLabel: yard.person.activityLabel,
        distance: yard.distance,
      };
    }

    this.noticeNdc.set(ndcX, ndcY);
    this.noticeRay.setFromCamera(this.noticeNdc, camera);
    const ray = this.noticeRay.ray;
    const box = this.pickResBox;
    const hit = this.pickResHit;
    for (const ped of this.pedestrians) {
      if (ped.gone || (ped.visit?.stage === "stay" && ped.visit.hidden)) continue;
      const y = this.heightOf(ped.from);
      const s = ped.child ? 0.72 : 1.0;
      const halfW = (isTouch ? 0.42 : 0.28) * s;
      box.min.set(ped.x - halfW, y, ped.z - halfW);
      box.max.set(ped.x + halfW, y + 1.55 * s, ped.z + halfW);
      const pt = ray.intersectBox(box, hit);
      if (!pt) continue;
      const dist = ray.origin.distanceTo(pt);
      if (!candidate || dist < candidate.distance) {
        candidate = {
          home: ped.home,
          name: ped.name,
          child: ped.child,
          activityLabel: ped.activityLabel ?? "Spaziert im Viertel",
          distance: dist,
        };
      }
    }
    if (!candidate) return null;

    const city = this.shown;
    if (city && candidate.home >= 0) {
      const { x: hx, y: hy } = cellCoords(city, candidate.home);
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const cx = hx + dx;
          const cy = hy + dy;
          if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) continue;
          const idx = cellIndex(city, cx, cy);
          const lvl = city.levels[idx] ?? 0;
          const svc = city.services[idx] ?? 0;
          if (lvl <= 0 && svc === ServiceKind.None) continue;
          const world = cellToWorld(city, cx, cy);
          const baseY = this.heightOf(idx);
          const h = lvl > 0 ? 1.8 + lvl * 1.15 : 2.8;
          const half = CELL_SIZE * 0.42;
          box.min.set(world.x - half, baseY, world.z - half);
          box.max.set(world.x + half, baseY + h, world.z + half);
          const bPt = ray.intersectBox(box, hit);
          if (bPt && ray.origin.distanceTo(bPt) < candidate.distance - 0.15) {
            return null;
          }
        }
      }
    }
    return { home: candidate.home, name: candidate.name, child: candidate.child, activityLabel: candidate.activityLabel };
  }

  pickCar(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, aspect = 1): Walker | null {
    const point = this.pickPoint;
    let best: Walker | null = null;
    // 0.196: tightened touch hit radius (was 0.1) so taps near bottom dock don't grab distant cars.
    let bestDistance = isTouch ? 0.072 : 0.065;
    for (const walker of this.walkers) {
      // 0.138: parked cars stand in their bay on the Parkplatz, not on the road — pick them there.
      const bay = this.parking.bayPose(walker.id);
      if (bay) point.set(bay.x, bay.y + 0.5, bay.z).project(camera);
      else {
        const y = this.driveHeight(walker.from) + (this.driveHeight(walker.to) - this.driveHeight(walker.from)) * walker.t;
        point.set(walker.x, y + 0.45, walker.z).project(camera);
      }
      const distance = Math.hypot((point.x - ndcX) * aspect, point.y - ndcY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = walker;
      }
    }
    return best;
  }

  /** 0.162 (Test): screen positions of the cars driving on roads. */
  roadCarScreens(camera: THREE.Camera, width: number, height: number): { x: number; y: number; id: string; parked: boolean; wx: number; wz: number }[] {
    const point = this.pickPoint;
    const out: { x: number; y: number; id: string; parked: boolean; wx: number; wz: number }[] = [];
    for (const walker of this.walkers) {
      const bay = this.parking.bayPose(walker.id);
      const y = bay ? bay.y + 0.5 : this.driveHeight(walker.from) + (this.driveHeight(walker.to) - this.driveHeight(walker.from)) * walker.t + 0.5;
      point.set(bay ? bay.x : walker.x, y, bay ? bay.z : walker.z).project(camera);
      out.push({ x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, id: walker.id, parked: !!bay, wx: bay ? bay.x : walker.x, wz: bay ? bay.z : walker.z });
    }
    return out;
  }

  /** 0.138 (Test): screen position of the first parked car that is in view. */
  parkedCarScreen(camera: THREE.Camera, width: number, height: number): { x: number; y: number; id: string } | null {
    // 0.138.1: the most central parked car in view (the old version took the first one only).
    const point = this.pickPoint;
    let best: { x: number; y: number; id: string } | null = null;
    let bestScore = Infinity;
    for (const walker of this.walkers) {
      const bay = this.parking.bayPose(walker.id);
      if (!bay) continue;
      point.set(bay.x, bay.y + 0.5, bay.z).project(camera);
      if (Math.abs(point.x) > 0.85 || Math.abs(point.y) > 0.7 || point.z >= 1) continue;
      const score = Math.hypot(point.x, point.y);
      if (score < bestScore) {
        bestScore = score;
        best = { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, id: walker.id };
      }
    }
    return best;
  }

  /** 0.138.1 (tests): world position of the bay of the first parked car. */
  parkedBayWorld(): { x: number; z: number } | null {
    for (const walker of this.walkers) {
      const bay = this.parking.bayPose(walker.id);
      if (bay) return { x: bay.x, y: bay.y, z: bay.z, id: walker.id } as { x: number; z: number };
    }
    return null;
  }

  /** 0.138.1 (tests): parking search state plus the gate inputs. */
  parkingDebug(): Record<string, number | boolean> {
    return { ...this.parking.debug(), walkers: this.walkers.length, population: this.population, enabled: this.walkers.length >= 4 && this.population >= 60 };
  }

  /** True when the pointer hits the city feedback notice board. */
  pickNoticeBoard(camera: THREE.Camera, ndcX: number, ndcY: number): boolean {
    if (!this.noticeBoard.visible) return false;
    this.noticeNdc.set(ndcX, ndcY);
    this.noticeRay.setFromCamera(this.noticeNdc, camera);
    return this.noticeRay.intersectObject(this.noticeBoard, false).length > 0;
  }

  noticeBoardCell(): number {
    return this.noticeCell;
  }

  private syncNoticeBoard(city: CityState): void {
    const spot = cityNoticeSpot(city);
    if (!spot) {
      this.noticeBoard.visible = false;
      this.noticeCell = -1;
      return;
    }
    const { x, y } = cellCoords(city, spot.cell);
    const at = cellToWorld(city, x, y);
    this.noticeBoard.position.set(at.x, this.heightOf(spot.cell), at.z);
    this.noticeBoard.rotation.set(0, spot.yaw, 0);
    this.noticeBoard.visible = true;
    this.noticeCell = spot.cell;
  }

  /**
   * 0.141.1: next cell along the agent's cached route. Plans a new trip to a reachable destination
   * when the route is finished or no longer valid. Returns null if nothing can be planned now.
   */
  private nextOnRoute(agent: { id: string; from: number; to: number; route?: number[]; goal?: number; trip?: number }, pedestrian: boolean): number | null {
    const here = agent.to;
    const route = agent.route;
    const valid = route !== undefined && route.length > 0 && (this.graph.get(here) ?? []).includes(route[0]!) && this.graph.has(route[0]!);
    if (valid) {
      const next = route![0]!;
      route!.shift();
      return next;
    }
    const atGoal = agent.goal !== undefined && agent.goal === here;
    const broken = route !== undefined && route.length > 0;
    if (!atGoal && !broken && route !== undefined && agent.goal !== undefined && this.destSet.has(agent.goal)) {
      // route empty but goal not reached: inconsistent, replan
    }
    if (this.planBudget <= 0 && !broken) return null;
    this.planBudget -= 1;
    agent.trip = (agent.trip ?? 0) + 1;
    const seed = hashCode(agent.id) + agent.trip * 131 + here;
    const trip = (pedestrian ? this.planWalk(agent as Pedestrian, here, seed) : null) ?? this.planTrip(here, agent.from, seed, pedestrian ? 2 : 3);
    if (!trip) {
      agent.route = undefined;
      agent.goal = undefined;
      // Dead end with no destination: turn back along the only link.
      const links = (this.graph.get(here) ?? []).filter((l) => this.graph.has(l));
      if (links.length === 0) return null;
      const back = links.includes(agent.from) ? agent.from : links[0]!;
      return back;
    }
    agent.goal = trip.goal;
    agent.route = trip.path.slice(1);
    return trip.path[0]!;
  }

  /** 0.141.1: true when the edge the agent is on no longer exists. */
  private edgeGone(from: number, to: number): boolean {
    if (!this.graph.has(from) || !this.graph.has(to)) return true;
    if (from === to) return (this.graph.get(from) ?? []).length === 0;
    return !(this.graph.get(from) ?? []).includes(to);
  }

  private advance(walker: Walker): void {
    const known = walker.next !== undefined && this.graph.has(walker.next) && (this.graph.get(walker.to) ?? []).includes(walker.next) ? walker.next : null;
    const next = known ?? this.nextOnRoute(walker, false);
    if (next === null) {
      // Wait at the end of the edge only until a plan is available; never freeze at t >= 1 forever.
      walker.t = 0.999;
      return;
    }
    walker.prev = walker.from;
    walker.from = walker.to;
    walker.to = next;
    walker.next = undefined;
    walker.t = Math.max(0, Math.min(0.2, walker.t - 1));
  }

  /** Turn round on the spot (blocked for good): other lane, opposite direction. */
  private turnCar(walker: Walker): void {
    const from = walker.from;
    walker.from = walker.to;
    walker.to = from;
    walker.t = Math.max(0, Math.min(0.999, 1 - walker.t));
    walker.prev = undefined;
    walker.next = undefined;
  }

  private carReachedHome(walker: Walker): boolean {
    const city = this.shown;
    if (!city) return false;
    const home = nearestRoad(city, walker.home, this.roadList.length ? this.roadList : [...this.graph.keys()]);
    const spot = this.point(home);
    return Math.hypot(walker.x - spot.x, walker.z - spot.z) < CELL_SIZE * 0.85;
  }

  private advanceWheelSpin(walker: Walker): void {
    if (walker.wheelX === undefined || walker.wheelZ === undefined) {
      walker.wheelX = walker.x;
      walker.wheelZ = walker.z;
      return;
    }
    const dx = walker.x - walker.wheelX;
    const dz = walker.z - walker.wheelZ;
    walker.wheelX = walker.x;
    walker.wheelZ = walker.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4 || dist > 6) return;
    const from = this.point(walker.from);
    const to = this.point(walker.to);
    const fx = to.x - from.x;
    const fz = to.z - from.z;
    const sign = dx * fx + dz * fz < 0 ? -1 : 1;
    walker.wheelSpin = (walker.wheelSpin ?? 0) + (sign * dist) / 0.38;
  }

  private readonly lanePoint = { x: 0, z: 0, yaw: 0 };

  private placeCar(walker: Walker): void {
    lanePose(
      this.point(walker.from),
      this.point(walker.to),
      walker.t,
      walker.prev !== undefined ? this.point(walker.prev) : null,
      walker.next !== undefined ? this.point(walker.next) : null,
      this.lanePoint,
    );
    walker.x = this.lanePoint.x;
    walker.z = this.lanePoint.z;
    walker.yaw = this.lanePoint.yaw;
  }

  private carTurning(walker: Walker, early = 0): boolean {
    const cell = walker.t < TURN ? walker.prev : walker.t > 1 - TURN - early ? walker.next : undefined;
    if (cell === undefined) return false;
    const width = this.shown?.width ?? 1;
    const line = (a: number, b: number) => Math.abs(a - b) >= width;
    return line(walker.from, walker.to) !== line(cell, walker.t < TURN ? walker.from : walker.to) || cell === (walker.t < TURN ? walker.to : walker.from);
  }

  /** Cars somebody left at the roadside: the traffic steers around them. */
  leftCars: readonly { x: number; z: number; yaw: number }[] = [];

  /** How far to the right (negative: left) a car goes to get past the cars left there, and how much it turns for that. */
  private swerve(x: number, z: number, yaw: number): { off: number; turn: number } {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    let off = 0;
    let turn = 0;
    for (const left of this.leftCars) {
      const [dx, dz] = [left.x - x, left.z - z];
      const along = Math.abs(dx * s + dz * c);
      const right = -dx * c + dz * s;
      const across = Math.abs(Math.sin(left.yaw - yaw));
      const need = 1.2 + 1.05 + across * 1.85 - Math.abs(right);
      if (along > 13 || need <= 0) continue;
      const k = Math.min(1, (13 - along) / 8);
      const way = right < -0.4 ? 1 : -1;
      const to = way * Math.min(need, way > 0 ? 1.1 : 3);
      if (Math.abs(to) < Math.abs(off)) continue;
      off = to * k * k * (3 - 2 * k);
      turn = (to * 6 * k * (1 - k) / 8) * (dx * s + dz * c > 0 ? -1 : 1);
    }
    return { off, turn };
  }

  /** What the camera sees glides after the car, so a lane change or turning round never jumps. */
  private glideCar(walker: Walker): void {
    let yaw = walker.yaw ?? 0;
    let { x, z } = walker;
    if (this.leftCars.length > 0) {
      const { off, turn } = this.swerve(x, z, yaw);
      x -= Math.cos(yaw) * off;
      z += Math.sin(yaw) * off;
      yaw += turn;
    }
    if (walker.vx === undefined || walker.vz === undefined || walker.vyaw === undefined || Math.hypot(walker.vx - x, walker.vz - z) > 7) {
      walker.vx = x;
      walker.vz = z;
      walker.vyaw = yaw;
      return;
    }
    const dt = Math.max(0.001, Math.min(0.1, this.frameDt));
    const k = 1 - Math.exp(-dt * 14);
    walker.vx += (x - walker.vx) * k;
    walker.vz += (z - walker.vz) * k;
    walker.vyaw += Math.atan2(Math.sin(yaw - walker.vyaw), Math.cos(yaw - walker.vyaw)) * (1 - Math.exp(-dt * 11));
  }

  private carHalf(walker: Walker): number {
    return (walker.half ??= Math.max(1.6, (this.fleetMeshes.get(fleetKeyFor(walker))?.size[2] ?? 3.9) / 2));
  }

  /** The way over the junction at the end of the edge. */
  private carWay(walker: Walker): { in: number; out: number } | null {
    if (walker.next === undefined) return null;
    const { x, z } = this.point(walker.to);
    const before = heading(this.point(walker.from), { x, z });
    return { in: before, out: heading({ x, z }, this.point(walker.next)) };
  }

  /** So far the car can still go before it has to stand. */
  private carRoom(walker: Walker): number {
    const a = this.point(walker.from);
    const [ax, az] = [a.x, a.z];
    const b = this.point(walker.to);
    const fx = b.x - ax;
    const fz = b.z - az;
    const len = Math.hypot(fx, fz) || 1;
    const nx = fx / len;
    const nz = fz / len;
    const stuck = walker.stuck ?? 0;
    const half = this.carHalf(walker);
    let room = CAR_SIGHT;
    const toLine = (HALT - walker.t) * len;
    if (this.incidents.accidentCells().has(walker.to)) room = Math.max(0, toLine);
    const me = this.traveller;
    if (me && stuck < 9) {
      // Der Spieler steht oder fährt vor der Stoßstange: anhalten statt durchfahren.
      const px = me.x - walker.x;
      const pz = me.z - walker.z;
      const front = px * nx + pz * nz;
      if (front > 1.4 && front < 14 && Math.abs(px * nz - pz * nx) < 1.1 + me.wide) room = Math.min(room, front - half - 2 - me.wide);
    }
    if (this.pedCrossing && stuck < 4) {
      for (let step = 2.6; step < 9; step += PED_GAP + 1.5) for (const ped of this.pedNear.near(walker.x + nx * step, walker.z + nz * step)) {
        // Somebody standing at the edge of the lane lets the car pass; after four seconds it creeps on anyway.
        if (!ped.crossing) continue;
        const px = ped.x - walker.x;
        const pz = ped.z - walker.z;
        const front = px * nx + pz * nz;
        // Stop in front of the crossing; whoever has the bonnet on it already drives on and clears it.
        if (front > 2.3 && front < 11 && Math.abs(px * nz - pz * nx) < ((ped.pace ?? 0) > 0.15 ? 2.4 : 1.2)) room = Math.min(room, front - half - 1.4);
      }
    }
    // A junction with three or four roads: in one after the other, only ways that do not meet at the same time
    const links = this.graph.get(walker.to)?.length ?? 0;
    if (walker.inside === walker.from && walker.t > CLEAR) walker.inside = undefined;
    const asks = links > 2 && walker.inside !== walker.to && toLine < 9;
    const way = asks ? this.carWay(walker) : null;
    let free = true;
    for (const other of this.carNear.near(walker.x, walker.z)) {
      if (other.id === walker.id || this.parking.isParked(other.id)) continue;
      // The same way: whoever is in front, up to the road after the next cell
      let gap = Infinity;
      if (other.from === walker.from && other.to === walker.to) {
        if (other.t > walker.t || (other.t === walker.t && other.id < walker.id)) gap = (other.t - walker.t) * len;
      } else if (other.from === walker.to && other.to !== walker.from && (other.to === walker.next || (other.prev === walker.from && other.t < TURN))) gap = (1 - walker.t + other.t) * len;
      if (gap < Infinity) room = Math.min(room, gap - half - this.carHalf(other) - 0.9);
      if (!asks || !free || other.inside !== walker.to || stuck > 8) continue;
      const theirs = other.to === walker.to ? this.carWay(other) : other.prev === undefined ? null : { in: this.carHeading(other.prev, other.from), out: this.carHeading(other.from, other.to) };
      if (!way || !theirs || waysMeet(way, theirs)) free = false;
    }
    if (asks) {
      // In only when the car fits out on the other side
      if (free && way && toLine < 2.5 && (stuck > 8 || room > (1 - HALT + 0.2) * len - 2 || room >= CAR_SIGHT)) walker.inside = walker.to;
      else if (toLine > -1.2) room = Math.min(room, Math.max(0, toLine));
    }
    return room;
  }

  private carHeading(from: number, to: number): number {
    const { x, z } = this.point(from);
    return heading({ x, z }, this.point(to));
  }

  private paintCars(): void {
    for (const key of this.carSlots.keys()) this.carSlots.set(key, 0);
    for (const entry of this.fleetMeshes.values()) entry.count = 0;
    let lights = 0;
    let cones = 0;
    for (const walker of this.walkers) {
      const bay = this.parking.bayPose(walker.id);
      if (bay) {
        if (this.putFleet(walker, bay.x, bay.y + 0.12, bay.z, bay.rot)) continue;
        const parkedKind = this.carMeshes.has(walker.kind) ? walker.kind : "sedan";
        const parkedMesh = this.carMeshes.get(parkedKind);
        const parkedSlot = this.carSlots.get(parkedKind) ?? 0;
        if (parkedMesh && parkedSlot < 80) {
          this.put(parkedMesh, parkedSlot, bay.x, bay.y + 0.12, bay.z, 1, 1, 1, bay.rot, walker.color);
          this.carSlots.set(parkedKind, parkedSlot + 1);
        }
        continue;
      }
      const stormEvac = this.stormState?.evacuation ?? 0;
      if (stormEvac > 0.05 && !this.stormState?.tornado?.active) {
        const carBucket = (Math.abs(hashCode(walker.id)) % 100) / 100;
        if (carBucket < stormEvac * 0.92) continue;
      }
      this.placeCar(walker);
      this.glideCar(walker);
      const cx = walker.vx!;
      const cz = walker.vz!;
      const rotY = walker.vyaw!;
      // All four wheels on the road: height under the car, tilt from the road before and behind it
      const reachX = Math.sin(rotY) * 1.3;
      const reachZ = Math.cos(rotY) * 1.3;
      const between = this.driveHeight(walker.from) + (this.driveHeight(walker.to) - this.driveHeight(walker.from)) * walker.t;
      const front = this.roadTop(cx + reachX, cz + reachZ, false) ?? this.roadTop(cx, cz, false) ?? between;
      const back = this.roadTop(cx - reachX, cz - reachZ, false) ?? this.roadTop(cx, cz, false) ?? between;
      let y = Math.max(this.roadTop(cx, cz, false) ?? between, (front + back) / 2) + 0.01;
      if (this.shown?.progress?.street) {
        if (walker.vy !== undefined && walker.vy > y && walker.vy < y + 3) y = Math.max(y, walker.vy - Math.min(0.1, this.frameDt) * 5);
        walker.vy = y;
      }
      const lean = (front - back) / Math.hypot(2.6, front - back);
      const kind = this.carMeshes.has(walker.kind) ? walker.kind : "sedan";
      const mesh = this.carMeshes.get(kind);
      if (!mesh) continue;
      // A passing car must not swallow the walker's view (its dark roof fills the screen at eye height).
      if (this.traveller?.foot && Math.hypot(cx - this.traveller.x, cz - this.traveller.z) < 3.4) continue;
      const slot = this.carSlots.get(kind) ?? 0;
      const fleetSize = this.fleetMeshes.get(fleetKeyFor(walker))?.size;
      const tornadoLift = this.stormState?.tornado?.active ? tornadoCarPose(this.stormState.tornado, cx, y, cz, this.seaTime, Math.abs(hashCode(walker.id))) : null;
      if (tornadoLift) {
        if (slot >= 80) continue;
        this.dummy.position.set(tornadoLift.x, tornadoLift.y, tornadoLift.z);
        this.dummy.rotation.set(tornadoLift.rx, tornadoLift.ry, tornadoLift.rz);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(slot, this.dummy.matrix);
        mesh.setColorAt(slot, new THREE.Color(walker.color));
        this.carSlots.set(kind, slot + 1);
        continue;
      }
      if (!this.putFleet(walker, cx, y, cz, rotY, lean)) {
        if (slot >= 80) continue;
        this.put(mesh, slot, cx, y, cz, 1, 1, 1, rotY, walker.color);
        this.leanInto(mesh, slot, lean);
        this.carSlots.set(kind, slot + 1);
      }
      // Lichtpunkte passend zur Fahrzeuglänge setzen (Bus und Laster sind länger als PKW).
      const nose = fleetSize ? fleetSize[2] / 2 - 0.1 : 1.95;
      const tail = fleetSize ? fleetSize[2] / 2 - 0.15 : 1.88;
      if ((this.nightLit || this.lastNightAmt > 0.22) && lights + 3 < 320) {
        const fx = Math.sin(rotY);
        const fz = Math.cos(rotY);
        const rx = Math.cos(rotY) * 0.52;
        const rz = -Math.sin(rotY) * 0.52;
        // Warm-white headlights
        this.put(this.headlights, lights, cx + fx * nose + rx, y + 0.56 + lean * nose, cz + fz * nose + rz, 0.48, 0.28, 0.2, rotY, 0xfff7dc);
        lights += 1;
        this.put(this.headlights, lights, cx + fx * nose - rx, y + 0.56 + lean * nose, cz + fz * nose - rz, 0.48, 0.28, 0.2, rotY, 0xfff7dc);
        lights += 1;
        // Vivid red taillights
        this.put(this.headlights, lights, cx - fx * tail + rx, y + 0.55 - lean * tail, cz - fz * tail + rz, 0.44, 0.22, 0.18, rotY, 0xff2b20);
        lights += 1;
        this.put(this.headlights, lights, cx - fx * tail - rx, y + 0.55 - lean * tail, cz - fz * tail - rz, 0.44, 0.22, 0.18, rotY, 0xff2b20);
        lights += 1;
        if (cones < 80) {
          this.put(this.carCones, cones, cx + fx * 5.0, y + 0.13 + lean * 5, cz + fz * 5.0, 4.2, 1, 7.2, rotY, 0xffe8b4);
          cones += 1;
        }
      }
    }
    for (const [key, instances] of this.carMeshes) this.finish(instances, this.carSlots.get(key) ?? 0);
    for (const entry of this.fleetMeshes.values()) {
      for (const part of entry.parts) this.finish(part.mesh, entry.count);
      if (entry.wheels) {
        this.finish(entry.wheels, entry.count);
        const spin = entry.wheels.geometry.getAttribute("aSpin") as THREE.InstancedBufferAttribute | undefined;
        if (spin) uploadUsed(spin, entry.count);
      }
    }
    // 0.182: Headlights & red taillights already glow from dusk (lastNightAmt > 0.22), not only at full night.
    const carLampsOn = this.nightLit || this.lastNightAmt > 0.22;
    this.finish(this.headlights, carLampsOn ? lights : 0);
    this.finish(this.carCones, carLampsOn ? cones : 0);
    this.parking.paint(this.walkers, (walker) => this.driveHeight((walker as Walker).from), !this.walking);
  }

  /** 0.137: Parkplatz lots of the shown city (bays survive re-syncs). */
  private syncParking(city: CityState): void {
    const lots: { index: number; x: number; y: number; z: number; yaw: number }[] = [];
    for (const index of cellsWith(city.services, ServiceKind.Parking)) {
      const world = this.point(index);
      lots.push({ index, x: world.x, y: this.heightOf(index), z: world.z, yaw: cityRotYaw(parkingRot(city, index)) });
    }
    this.parkingGates.sync(city, lots);
    this.parking.setLots(lots);
  }

  private readonly pickPoint = new THREE.Vector3();
  private readonly carNear = new NearBuckets<Walker>();
  private readonly pedNear = new NearBuckets<Pedestrian>();

  /** 0.138: the Parkplatz a car is parked on and how full it is (null while driving). */
  parkedCar(id: string): { lot: number; used: number; total: number } | null {
    const lot = this.parking.parkedLot(id);
    if (lot < 0) return null;
    const occ = this.parking.occupancy(lot);
    return occ ? { lot, ...occ } : null;
  }

  /** Who parks where and where it crashed: one player tells, the others show the same. */
  streetNews(): ParkingNews & { crashes: number[] } {
    return { ...this.parking.news(), crashes: this.incidents.cells };
  }

  adoptStreets(news: ParkingNews & { crashes: number[] }): void {
    const city = this.shown;
    if (!city) return;
    const here = new Set(this.walkers.map((walker) => walker.id));
    const missing = [...news.lots.flatMap(([, bays]) => bays), ...news.search].filter((id): id is string => id !== null && !here.has(id));
    if (missing.length > 0) for (const car of carsById(city, missing)) this.walkers.push(this.spawnCar(city, car));
    this.parking.adopt(news);
    this.incidents.adopt(city, news.crashes);
  }

  /** 0.137: occupied / total bays of a Parkplatz, plus cars that gave up searching. */
  parkingInfo(index: number): { used: number; total: number; misses: number } | null {
    const occ = this.parking.occupancy(index);
    return occ ? { ...occ, misses: this.parking.misses } : null;
  }

  private pedStamp = "";

  private syncPedestrians(city: CityState): void {
    const base = this.quality.level === "low" ? 18 : this.quality.level === "medium" ? 36 : 56;
    // 0.135: the cap also grows with the population on phones (low quality), so a city of 300+ shows more walkers by day.
    const popScale = this.quality.level === "low" ? Math.max(1, Math.min(1.6, 0.8 + this.population / 1000)) : crowdScale(this.population);
    const plan = Math.round(base * popScale);
    // Who is out changes with the clock, not every tick: plan again every few seconds or when the city changed.
    const stamp = `${Math.floor(city.tick / 6)}:${city.revision}:${plan}:${this.graphVersion}`;
    if (stamp === this.pedStamp) return;
    this.pedStamp = stamp;
    const roster = streetPedestrians(city, plan);
    const previous = this.pedById;
    const first = this.pedestrians.length === 0;
    const next: Pedestrian[] = [];
    const byId = new Map<string, Pedestrian>();
    for (const entry of roster) {
      let ped = previous.get(entry.id);
      if (ped) {
        // Back in the roster while walking home: carry on as a normal walker.
        ped.leaving = false;
        ped.leaveAt = undefined;
        ped.gone = false;
        ped.activityLabel = entry.activityLabel;
        if (ped.purpose !== entry.purpose) {
          ped.purpose = entry.purpose;
          ped.workplace = entry.workplace;
        }
      } else ped = this.spawnPedestrian(city, entry, first, byId);
      next.push(ped);
      byId.set(ped.id, ped);
    }
    // 0.163: people who dropped out of the roster (time of day, full streets) never pop away mid-street —
    // they head home and are gone once the door closes behind them.
    for (const ped of this.pedestrians) {
      if (byId.has(ped.id) || ped.gone || (ped.visit?.stage === "stay" && ped.visit.hidden)) continue;
      if (!ped.leaving) {
        ped.leaving = true;
        ped.leaveAt = city.tick + 400;
        // Commuters still finish their way to work, everybody else turns home.
        if (ped.purpose !== "work" || ped.with !== undefined) this.sendHome(city, ped);
      }
      // Safety net: nobody wanders home for longer than three minutes.
      if (city.tick > (ped.leaveAt ?? Infinity)) continue;
      next.push(ped);
      byId.set(ped.id, ped);
    }
    this.pedestrians = next;
    this.pedById = byId;
  }

  /** The road cell right next to a building (and the direction from there to its door), or null. */
  private doorBeside(city: CityState, cell: number): { road: number; door: Vec } | null {
    const { x, y } = cellCoords(city, cell);
    let best: { road: number; door: Vec } | null = null;
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const road = ny * city.width + nx;
      if ((this.graph.get(road)?.length ?? 0) === 0) continue;
      best ??= { road, door: { x: -dx, z: -dy } };
    }
    return best;
  }

  private sendHome(city: CityState, ped: Pedestrian): void {
    const beside = this.doorBeside(city, ped.home);
    const home = beside?.road ?? nearestRoad(city, ped.home, this.roadList);
    if (ped.visit?.stage === "stay") ped.visit.secs = Math.min(ped.visit.secs, 1);
    ped.wait = undefined;
    ped.chat = undefined;
    ped.goal = home;
    ped.target = beside ? ped.home : undefined;
    const path = this.roadPath(ped.to, home);
    if (path) ped.route = path.slice();
    else ped.gone = true;
  }

  private spawnPedestrian(city: CityState, entry: StreetPedestrian, first: boolean, others: Map<string, Pedestrian>): Pedestrian {
    const beside = this.doorBeside(city, entry.home);
    const nearest = beside?.road ?? nearestRoad(city, entry.home, this.roadList);
    const links = this.graph.get(nearest) ?? [];
    const to = links[0] ?? nearest;
    const seed = Math.abs(hashCode(entry.id));
    const side = seed % 2 === 0 ? 1 : -1;
    let t = (seed % 100) / 100;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const hit = this.pedestrians.some(
        (other) => other.side === side && other.from === nearest && other.to === to && Math.abs(other.t - t) < 0.2,
      );
      if (!hit) break;
      t = (t + 0.19) % 1;
    }
    const adult = !entry.child;
    const ped: Pedestrian = {
      id: entry.id,
      home: entry.home,
      name: entry.name,
      child: entry.child,
      look: seedForName(seed, entry.name, entry.child),
      from: nearest,
      to,
      t,
      speed: entry.child ? 0.32 + (seed % 20) / 100 : 0.28 + (seed % 18) / 100,
      color: entry.color,
      happy: entry.happy,
      activityLabel: entry.activityLabel,
      side,
      x: 0,
      z: 0,
      walked: t,
      purpose: entry.purpose,
      workplace: entry.workplace,
      chatRest: 4 + (seed % 20),
    };
    // Somebody already on the way doesn't get company out of thin air: a latecomer goes alone.
    const wanted = entry.with !== undefined ? others.get(entry.with) : undefined;
    const lead = wanted && (first || (wanted.visit?.stage === "stay" && wanted.visit.hidden)) ? wanted : undefined;
    if (lead) {
      ped.with = lead.id;
      ped.place = 1;
      for (const other of others.values()) if (other.with === lead.id) ped.place += 1;
      if (first) {
        this.placePed(lead);
        ped.x = lead.x;
        ped.z = lead.z;
        ped.waypoints = [];
      }
    } else if (adult) {
      if (entry.purpose === "stroll" && seed % 6 === 1) {
        ped.runner = true;
        ped.speed *= 1.5;
        ped.activityLabel = "Joggt durchs Viertel";
      } else if ((entry.purpose === "stroll" || entry.purpose === "park") && seed % 4 === 0) {
        ped.dog = DOG_COLORS[seed % DOG_COLORS.length];
        ped.activityLabel = "Geht mit dem Hund raus";
      }
    }
    if (adult && seed % 10 < 8) ped.umbrella = UMBRELLA_COLORS[(seed >> 3) % UMBRELLA_COLORS.length];
    // Newcomers step out of their front door; only a freshly opened city starts with people on the way.
    if (!first && beside) {
      const shift = 0;
      ped.from = links[0] ?? nearest;
      ped.to = nearest;
      ped.visit = { stage: "stay", cell: entry.home, road: nearest, door: beside.door, shift, secs: lead ? 0.2 : (seed % 40) / 10, hidden: true };
      const at = this.point(nearest);
      ped.x = at.x + beside.door.x * DOOR_DEPTH;
      ped.z = at.z + beside.door.z * DOOR_DEPTH;
      ped.waypoints = [{ x: ped.x, z: ped.z }];
    }
    return ped;
  }

  /** Next destination of somebody on foot, by what they are out for. Null = anywhere will do. */
  private planWalk(ped: Pedestrian, here: number, seed: number): { goal: number; path: number[] } | null {
    ped.target = undefined;
    const comp = this.roadComp.get(here);
    if (comp === undefined || !this.shown) return null;
    const reach = (place: { road: number; cell: number }): { goal: number; path: number[] } | null => {
      if (this.roadComp.get(place.road) !== comp) return null;
      const path = this.roadPath(here, place.road);
      if (!path || path.length === 0) return null;
      ped.target = place.cell;
      return { goal: place.road, path };
    };
    if (ped.leaving && ped.purpose !== "work") {
      const beside = this.doorBeside(this.shown, ped.home);
      return beside ? reach({ road: beside.road, cell: ped.home }) : null;
    }
    if (ped.purpose === "work" && ped.workplace !== undefined) {
      const beside = this.doorBeside(this.shown, ped.workplace);
      return beside ? reach({ road: beside.road, cell: ped.workplace }) : null;
    }
    // Errands and strolls alternate: shop, a round, the park, a round …
    const step = (ped.trip ?? 1) % 4;
    const kind = ped.purpose === "school" ? "school"
      : ped.purpose === "home" || ped.purpose === "chat" ? "home"
      : ped.purpose === "shop" ? (step === 2 ? "park" : step === 0 ? null : "shop")
      : ped.purpose === "park" ? (step === 0 ? null : step === 3 ? "shop" : "park")
      : ped.runner ? null
      : step === 2 ? "park" : step === 3 ? "shop" : null;
    if (kind === null) return null;
    if (ped.purpose === "home") {
      const beside = this.doorBeside(this.shown, ped.home);
      return beside ? reach({ road: beside.road, cell: ped.home }) : null;
    }
    const pool = this.pedPlaces[kind].filter((place) => place.road !== here && this.roadComp.get(place.road) === comp);
    if (pool.length === 0) return null;
    // One of the nearest few — nobody crosses the whole island for bread rolls.
    const at = cellCoords(this.shown, here);
    const far = (place: { road: number }) => {
      const spot = cellCoords(this.shown!, place.road);
      return Math.abs(spot.x - at.x) + Math.abs(spot.y - at.y);
    };
    const near = pool.map((place) => ({ place, d: far(place) })).sort((a, b) => a.d - b.d).slice(0, 5);
    return reach(near[Math.abs(seed) % near.length]!.place);
  }

  /** Arrived at the road cell beside the target: walk up to the door (or into the park). */
  private startVisit(ped: Pedestrian, road: number, cell: number): boolean {
    const city = this.shown;
    if (!city) return false;
    const a = cellCoords(city, road);
    const b = cellCoords(city, cell);
    const door = { x: b.x - a.x, z: b.y - a.y };
    if (Math.abs(door.x) + Math.abs(door.z) !== 1) return false;
    const from = this.point(ped.from);
    const at = this.point(road);
    const len = Math.hypot(at.x - from.x, at.z - from.z);
    if (len < 0.1) return false;
    const seed = Math.abs(hashCode(ped.id)) + (ped.trip ?? 0) * 17;
    const park = city.services[cell] === ServiceKind.Park;
    const shift = park ? ((seed % 9) - 4) * 0.6 : 0;
    const atHome = cell === ped.home;
    const secs = ped.purpose === "work" && cell === ped.workplace ? 99999
      : park ? 7 + (seed % 9)
      : atHome ? 14 + (seed % 14)
      : city.services[cell] === ServiceKind.School ? 60
      : 6 + (seed % 8);
    ped.visit = { stage: "in", cell, road, door, shift, secs, hidden: !park };
    const along = { x: (at.x - from.x) / len, z: (at.z - from.z) / len };
    const arms = (this.graph.get(road) ?? []).length;
    ped.waypoints = wayToDoor(at, along, ped.side, door, park ? 6.2 + (seed % 5) * 0.25 : DOOR_DEPTH, shift, arms > 2);
    return true;
  }

  /** The way on from a finished visit. */
  private leaveVisit(ped: Pedestrian): void {
    const visit = ped.visit!;
    if (!ped.leaving && this.shown && ped.with === undefined && visit.hidden && this.shown.zones[visit.cell] === Zone.Commercial && Math.abs(hashCode(ped.id) + (ped.trip ?? 0)) % 3 !== 0) {
      ped.bag = BAG_COLORS[Math.abs(hashCode(ped.id)) % BAG_COLORS.length];
    }
    if (visit.cell === ped.home) {
      ped.bag = undefined;
      if (ped.leaving) {
        ped.gone = true;
        return;
      }
    }
    ped.target = undefined;
    const next = this.nextOnRoute(ped, true);
    if (next === null) {
      visit.secs = 0.5;
      return;
    }
    const at = this.point(visit.road);
    const to = this.point(next);
    const len = Math.hypot(to.x - at.x, to.z - at.z) || 1;
    const arms = (this.graph.get(visit.road) ?? []).length;
    const out = wayFromDoor(at, visit.door, { x: (to.x - at.x) / len, z: (to.z - at.z) / len }, ped.side, visit.shift, arms > 1);
    ped.prevFrom = ped.from;
    ped.from = visit.road;
    ped.to = next;
    ped.side = out.side;
    ped.waypoints = out.way;
    visit.stage = "out";
    visit.hidden = false;
  }

  /** A companion keeps beside (or behind) the one in front and does what they do. */
  private stepCompanion(ped: Pedestrian, lead: Pedestrian, dt: number): void {
    ped.from = lead.from;
    ped.to = lead.to;
    ped.side = lead.side;
    ped.prevFrom = lead.prevFrom;
    ped.t = lead.t;
    ped.trip = lead.trip;
    ped.goal = lead.goal;
    ped.crossing = lead.crossing;
    ped.stuck = 0;
    const indoors = lead.visit?.stage === "stay" && lead.visit.hidden;
    if (indoors) {
      ped.visit = lead.visit;
      ped.x = lead.x;
      ped.z = lead.z;
      ped.vx = undefined;
      return;
    }
    ped.visit = lead.visit;
    const from = this.point(ped.from);
    const to = this.point(ped.to);
    const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    const out = lead.visit?.stage === "stay" ? { x: lead.visit.door.z, z: lead.visit.door.x } : sideOf({ x: (to.x - from.x) / len, z: (to.z - from.z) / len }, ped.side);
    const door = lead.visit !== undefined && lead.visit.stage !== "stay";
    const yaw = lead.moveYaw ?? 0;
    const spot = besideLead(lead, yaw, out, ped.place ?? 1, door);
    const dx = spot.x - ped.x;
    const dz = spot.z - ped.z;
    const dist = Math.hypot(dx, dz);
    const top = lead.speed * CELL_SIZE * 1.5;
    const want = dist < 0.08 ? 0 : Math.min(top, dist * 3.2);
    const now = (ped.pace ?? 0) * top;
    const speed = now + (want - now) * Math.min(1, dt * 7);
    ped.pace = speed / top < 0.03 ? 0 : speed / top;
    const step = Math.min(dist, speed * dt);
    if (dist > 1e-4 && step > 0) {
      ped.x += (dx / dist) * step;
      ped.z += (dz / dist) * step;
      ped.walkDist = (ped.walkDist ?? 0) + step;
      ped.walked += step / CELL_SIZE;
    }
    // Walking: look where you go (the lead's way while close). Standing: turn to the others.
    const face = speed > 0.35 ? (dist > 0.6 ? Math.atan2(dx, dz) : yaw)
      : lead.chat !== undefined && lead.waitYaw !== undefined ? lead.waitYaw
      : Math.atan2(lead.x - ped.x, lead.z - ped.z);
    const old = ped.moveYaw ?? face;
    ped.moveYaw = old + Math.atan2(Math.sin(face - old), Math.cos(face - old)) * Math.min(1, dt * 6);
  }

  /** Auf den Spieler achten: vor Pitbike und Bagger zur Seite springen und schimpfen, Fußgänger grüßen. */
  private heedTraveller(ped: Pedestrian, dt: number): boolean {
    const me = this.traveller!;
    if (ped.visit?.stage === "stay" && ped.visit.hidden) return false;
    if (ped.leap !== undefined && ped.leap > 0) {
      const step = Math.min(dt, ped.leap) * LEAP_SPEED;
      ped.leap -= dt;
      ped.x += (ped.leapX ?? 0) * step;
      ped.z += (ped.leapZ ?? 0) * step;
      ped.walkDist = (ped.walkDist ?? 0) + step;
      ped.pace = 1;
      ped.moveYaw = Math.atan2(ped.leapX ?? 0, ped.leapZ ?? 1);
      if (ped.leap <= 0) {
        ped.wait = 2.6;
        ped.mood = "scold";
        ped.waitYaw = Math.atan2(me.x - ped.x, me.z - ped.z);
      }
      return true;
    }
    const dx = me.x - ped.x;
    const dz = me.z - ped.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 196) return false;
    const v2 = me.vx * me.vx + me.vz * me.vz;
    if (v2 > 9 && this.flightTime > (ped.leapAt ?? 0)) {
      const t = -(dx * me.vx + dz * me.vz) / v2;
      if (t <= 0 || t > 1) return false;
      const cx = dx + me.vx * t;
      const cz = dz + me.vz * t;
      const miss = Math.hypot(cx, cz);
      const need = me.wide + 0.75;
      if (miss >= need) return false;
      // Quer zur Fahrt ausweichen, auf die Seite, auf der man ohnehin steht.
      const v = Math.sqrt(v2);
      const side = -(cx * -me.vz + cz * me.vx) >= 0 ? 1 : -1;
      ped.leapX = (-me.vz / v) * side;
      ped.leapZ = (me.vx / v) * side;
      ped.leap = (need + 0.5 - miss) / LEAP_SPEED;
      ped.leapAt = this.flightTime + 4;
      ped.chat = undefined;
      ped.wait = undefined;
      return true;
    }
    if (!me.foot || d2 > 18 || d2 < 1 || this.flightTime < (ped.greetAt ?? 0)) return false;
    if (!ped.happy || ped.with !== undefined || ped.visit || ped.crossing || ped.runner || (ped.wait ?? 0) > 0 || this.rainyWalk) return false;
    const yaw = ped.moveYaw ?? 0;
    if ((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.sqrt(d2) < 0.35) return false;
    ped.greetAt = this.flightTime + 50 + (Math.abs(hashCode(ped.id)) % 40);
    if (Math.abs(hashCode(ped.id) + Math.floor(this.flightTime / 50)) % 5 > 2) return false;
    ped.mood = "greet";
    ped.wait = 1.9;
    return false;
  }

  /** Somebody landed a trick here: people nearby stop, look and cheer. */
  applaud(x: number, z: number): void {
    if (this.rainyWalk) return;
    for (const ped of this.pedestrians) {
      if (ped.gone || ped.crossing || ped.runner || ped.leaving || ped.with !== undefined || ped.visit || (ped.leap ?? 0) > 0) continue;
      if (Math.hypot(ped.x - x, ped.z - z) > 18 || ped.waypoints?.[0]?.cross) continue;
      ped.mood = "greet";
      ped.wait = 2.2 + (Math.abs(hashCode(ped.id)) % 10) / 8;
      ped.waitYaw = Math.atan2(x - ped.x, z - ped.z);
    }
  }

  /** Two people who know each other stop on the same sidewalk and talk for a moment. */
  private tryChat(ped: Pedestrian, other: Pedestrian): boolean {
    if (this.rainyWalk || (ped.chatRest ?? 0) > 0 || (other.chatRest ?? 0) > 0) return false;
    const busy = (p: Pedestrian) => p.runner || p.leaving || p.with !== undefined || p.visit !== undefined || p.crossing || (p.wait ?? 0) > 0 || p.purpose === "work" || p.purpose === "school";
    if (busy(ped) || busy(other)) return false;
    // Only on a plain piece of sidewalk, never on the kerb of a crossing.
    if (ped.waypoints?.[0]?.cross || other.waypoints?.[0]?.cross) return false;
    const pair = Math.abs(hashCode(ped.id) ^ hashCode(other.id));
    const likes = ped.purpose === "chat" || other.purpose === "chat" ? 2 : 1;
    if (pair % 5 >= likes + 1) {
      ped.chatRest = 5;
      return false;
    }
    const secs = 6 + (pair % 7);
    for (const [me, you] of [[ped, other], [other, ped]] as const) {
      me.wait = secs;
      me.chat = secs;
      me.chatTurn = me === ped ? 0 : 1;
      me.chatRest = 45 + (pair % 30);
      me.waitYaw = Math.atan2(you.x - me.x, you.z - me.z);
    }
    return true;
  }

  /** 0.161: continuous sidewalk/crosswalk waypoints across cell B when transitioning prevCell -> currCell -> nextCell. */
  private buildPedWaypoints(
    ped: Pedestrian,
    prevCell: number,
    currCell: number,
    nextCell: number,
    flipped: boolean,
  ): Array<{ x: number; z: number; cross?: boolean }> {
    const A = this.point(prevCell);
    const B = this.point(currCell);
    const C = this.point(nextCell);
    // On a Trampelpfad people walk on the trodden strip itself
    const curb = this.shown && isDirt(this.shown, currCell) ? 0.55 : CELL_SIZE * 0.41;
    const d1x = B.x - A.x;
    const d1z = B.z - A.z;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const u1x = d1x / l1;
    const u1z = d1z / l1;
    const oldSide = flipped ? -ped.side : ped.side;
    const n1x = -u1z * oldSide;
    const n1z = u1x * oldSide;

    const d2x = C.x - B.x;
    const d2z = C.z - B.z;
    const l2 = Math.hypot(d2x, d2z) || 1;
    const u2x = d2x / l2;
    const u2z = d2z / l2;
    const n2x = -u2z * ped.side;
    const n2z = u2x * ped.side;

    const exitX = B.x + u2x * (CELL_SIZE * 0.5) + n2x * curb;
    const exitZ = B.z + u2z * (CELL_SIZE * 0.5) + n2z * curb;
    const roadMask = this.shown ? this.shown.roads[currCell] & 0b1111 : 0;
    const bits = (roadMask & 1) + ((roadMask >> 1) & 1) + ((roadMask >> 2) & 1) + ((roadMask >> 3) & 1);
    const isJunction = bits >= 3;

    // U-turn: cross straight over the crosswalk to the opposite sidewalk.
    if (flipped) {
      return [
        { x: B.x - u1x * 3.48 + n1x * curb, z: B.z - u1z * 3.48 + n1z * curb },
        { x: B.x - u1x * 3.48 + n2x * curb, z: B.z - u1z * 3.48 + n2z * curb, cross: true },
        { x: exitX, z: exitZ },
      ];
    }

    const dot = u1x * u2x + u1z * u2z;
    // Straight through: continuous walk straight across the crosswalk (zero lateral jump!).
    if (dot > 0.5) {
      if (isJunction) {
        return [
          { x: B.x - u1x * 3.55 + n1x * curb, z: B.z - u1z * 3.55 + n1z * curb },
          { x: B.x + u1x * 3.55 + n2x * curb, z: B.z + u1z * 3.55 + n2z * curb, cross: true },
          { x: exitX, z: exitZ },
        ];
      }
      return [{ x: exitX, z: exitZ }];
    }

    // 90° turn: exact geometric intersection of incoming & outgoing sidewalks with a soft rounded corner fillet.
    // Inner turns stay cleanly on the sidewalk corner; outer turns walk straight over the crosswalks!
    const cornerX = B.x + n1x * curb + n2x * curb;
    const cornerZ = B.z + n1z * curb + n2z * curb;
    const isOuter = (u1x * n2x + u1z * n2z) > 0;
    const fillet = isOuter ? 0.65 : 0.72;
    const p1x = cornerX - u1x * fillet;
    const p1z = cornerZ - u1z * fillet;
    const p2x = cornerX + u2x * fillet;
    const p2z = cornerZ + u2z * fillet;
    if (isOuter) {
      return [
        { x: B.x - u1x * 3.55 + n1x * curb, z: B.z - u1z * 3.55 + n1z * curb },
        { x: p1x, z: p1z, cross: true },
        { x: p2x, z: p2z, cross: true },
        { x: exitX, z: exitZ, cross: isJunction },
      ];
    }
    // Inner corner: pull slightly clear of corner street furniture (±4.22).
    const midX = (p1x + p2x) * 0.5 - (n1x + n2x) * 0.14;
    const midZ = (p1z + p2z) * 0.5 - (n1z + n2z) * 0.14;
    return [
      { x: midX, z: midZ },
      { x: exitX, z: exitZ },
    ];
  }

  private advancePed(ped: Pedestrian): void {
    const prevFrom = ped.from;
    const before = ped.to;
    if (ped.visit) {
      if (ped.visit.stage === "in") {
        ped.visit.stage = "stay";
        return;
      }
      if (ped.visit.stage === "stay") return;
      ped.visit = undefined;
    }
    const arrived = ped.goal !== undefined && ped.goal === before && (ped.route?.length ?? 0) === 0;
    if (arrived && ped.target !== undefined && this.startVisit(ped, before, ped.target)) return;
    if (arrived && ped.leaving) {
      ped.gone = true;
      return;
    }
    const next = this.nextOnRoute(ped, true);
    if (next === null) {
      ped.t = 0.999;
      return;
    }
    const flipped = next === prevFrom;
    if (flipped) ped.side = -ped.side;
    ped.prevFrom = prevFrom;
    ped.from = before;
    ped.to = next;
    ped.t = 0;
    ped.waypoints = this.buildPedWaypoints(ped, prevFrom, before, next, flipped);
    this.watchAccident(ped, before);
    // Arrived at a destination (home, shop, park, service): short stop, then the next trip.
    if (arrived && !ped.runner && !this.rainyWalk) {
      const shop = this.shown ? this.besideShopOrPark(this.shown, before) : null;
      const roll = (hashCode(ped.id) + (ped.trip ?? 0) * 13) % 100;
      ped.wait = 1.2 + (roll % 6) * 0.5;
      if (shop !== null) ped.waitYaw = shop;
    }
  }

  /** An accident around the corner: most people stop once and look. */
  private watchAccident(ped: Pedestrian, cell: number): void {
    const cells = this.incidents.accidentCells();
    if (cells.size === 0 || !this.shown || ped.runner || ped.purpose === "work") return;
    const { x, y } = cellCoords(this.shown, cell);
    for (const at of cells) {
      const spot = cellCoords(this.shown, at);
      if (at === ped.gawked || Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y)) > 2) continue;
      ped.gawked = at;
      const world = this.point(at);
      ped.wait = 6 + (Math.abs(hashCode(ped.id)) % 6);
      ped.waitYaw = Math.atan2(world.x - ped.x, world.z - ped.z);
      return;
    }
  }

  /** 0.137: yaw toward a shop or park next to a road cell (or null). */
  private besideShopOrPark(city: CityState, index: number): number | null {
    const { x, y } = cellCoords(city, index);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const n = ny * city.width + nx;
      if ((city.zones[n] === Zone.Commercial && city.levels[n] > 0) || city.services[n] === ServiceKind.Park) return Math.atan2(dx, dy);
    }
    return null;
  }

  /** End of the current road edge on the pedestrian's sidewalk. */
  private edgePoint(ped: Pedestrian): { x: number; z: number } {
    const from = this.point(ped.from);
    const to = this.point(ped.to);
    const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    const n = sideOf({ x: (to.x - from.x) / len, z: (to.z - from.z) / len }, ped.side);
    return { x: (from.x + to.x) * 0.5 + n.x * CURB, z: (from.z + to.z) * 0.5 + n.z * CURB };
  }

  private placePed(ped: Pedestrian): void {
    const from = this.point(ped.from);
    const to = this.point(ped.to);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const curb = this.shown && isDirt(this.shown, ped.to) ? 0.55 : CELL_SIZE * 0.41;
    const ox = (-dz / len) * curb * ped.side;
    const oz = (dx / len) * curb * ped.side;
    ped.x = from.x + dx * ped.t + ox;
    ped.z = from.z + dz * ped.t + oz;
    if (ped.paceVar === undefined) {
      const h = Math.abs(hashCode(ped.id));
      ped.paceVar = 0.80 + ((h % 39) / 100);
    }
    if (ped.walkDist === undefined) ped.walkDist = ped.walked * CELL_SIZE;
    if (ped.moveYaw === undefined) ped.moveYaw = Math.atan2(dx, dz);
    if (!ped.waypoints || ped.waypoints.length === 0) {
      const exitX = (from.x + to.x) * 0.5 + ox;
      const exitZ = (from.z + to.z) * 0.5 + oz;
      ped.waypoints = [{ x: exitX, z: exitZ }];
    }
  }

  /** 0.161: check if an oncoming car is about to pass right through a pedestrian's crosswalk path. */
  private pedYieldForCar(ped: Pedestrian, dirX: number, dirZ: number): boolean {
    const probeX = ped.x + dirX * 1.45;
    const probeZ = ped.z + dirZ * 1.45;
    for (const car of this.carNear.near(probeX, probeZ)) {
      const dx = probeX - car.x;
      const dz = probeZ - car.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 4.6 * 4.6) continue;
      // Standing cars (jam, letting somebody across) don't count here, carOnWay looks after those.
      if ((car.stuck ?? 0) > 0.8) continue;
      // Only wait if the car is close and moving toward the crossing (or already inside it).
      if (dSq < 2.2 * 2.2) return true;
      const cFrom = this.point(car.from);
      const cTo = this.point(car.to);
      const cdx = cTo.x - cFrom.x;
      const cdz = cTo.z - cFrom.z;
      const cLen = Math.hypot(cdx, cdz) || 1;
      const toward = (dx * cdx + dz * cdz) / (cLen * Math.sqrt(dSq));
      if (toward > 0.35) return true;
    }
    return false;
  }

  /** Is the body of a car in the way of the next `reach` metres? */
  private carOnWay(ped: Pedestrian, dirX: number, dirZ: number, reach: number): boolean {
    for (const car of this.carNear.near(ped.x + dirX * reach * 0.5, ped.z + dirZ * reach * 0.5)) {
      if (this.parking.isParked(car.id)) continue;
      const a = this.point(car.from);
      const b = this.point(car.to);
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const cx = (b.x - a.x) / len;
      const cz = (b.z - a.z) / len;
      for (let step = Math.min(0.5, reach); step <= reach + 0.01; step += 0.8) {
        const px = ped.x + dirX * step - car.x;
        const pz = ped.z + dirZ * step - car.z;
        if (Math.abs(px * cx + pz * cz) < 2.3 && Math.abs(px * cz - pz * cx) < 1.15) return true;
      }
    }
    return false;
  }

  /** 0.161: continuous velocity-limited pedestrian stepping with crosswalk yielding, soft accel/decel & sidestepping. */
  private stepPedestrian(ped: Pedestrian, dt: number): void {
    if (!ped.visit && (!ped.waypoints || ped.waypoints.length === 0)) this.placePed(ped);
    ped.waypoints ??= [];
    const wps = ped.waypoints!;
    while (wps.length > 0 && Math.hypot(wps[0]!.x - ped.x, wps[0]!.z - ped.z) < 0.22) {
      wps.shift();
    }
    if (wps.length === 0) {
      this.advancePed(ped);
      if (ped.gone || ped.visit?.stage === "stay" || !ped.waypoints || ped.waypoints.length === 0) return;
    }
    const target = ped.waypoints![0]!;
    const dx = target.x - ped.x;
    const dz = target.z - ped.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const talkSoon = (ped.chatRest ?? 0) <= 0;

    // Gentle lateral separation from nearby pedestrians + slow down only when directly blocked.
    let sepX = 0;
    let sepZ = 0;
    let crowdFactor = 1;
    const detectGap = PED_GAP * 1.35;
    const detectGapSq = detectGap * detectGap;
    for (const other of this.pedNear.near(ped.x, ped.z)) {
      if (other.id === ped.id || other.with === ped.id || (other.visit?.hidden && other.visit.stage === "stay")) continue;
      const ox = ped.x - other.x;
      const oz = ped.z - other.z;
      const dSq = ox * ox + oz * oz;
      if (dSq >= detectGapSq || dSq < 1e-6) continue;
      const d = Math.sqrt(dSq);
      if (talkSoon && d > 0.75 && this.tryChat(ped, other)) return;
      const ahead = (-ox) * dirX + (-oz) * dirZ;
      // Detect oncoming pedestrians early so both smoothly keep right instead of dead-stopping.
      const otherYaw = other.moveYaw ?? 0;
      const headingDot = dirX * Math.sin(otherYaw) + dirZ * Math.cos(otherYaw);
      const oncoming = headingDot < -0.35;
      if (d < PED_GAP) {
        if (ahead > 0.18 && d < PED_GAP * 0.92) {
          crowdFactor = Math.min(crowdFactor, oncoming ? 0.55 : d < 0.58 ? 0.08 : 0.38);
        } else if (d < PED_GAP * 0.55 && Math.abs(ahead) <= 0.18 && ped.id > other.id) {
          crowdFactor = Math.min(crowdFactor, 0.25);
        }
      }
      const lat = ox * (-dirZ) + oz * dirX;
      const sign = oncoming ? 1 : lat >= 0 ? 1 : -1;
      const push = Math.max(0, (oncoming ? detectGap : PED_GAP) - d) * (oncoming ? 0.65 : 0.55);
      sepX += (-dirZ) * sign * push;
      sepZ += dirX * sign * push;
    }
    const sepLen = Math.hypot(sepX, sepZ);
    if (sepLen > 0.55) {
      sepX *= 0.55 / sepLen;
      sepZ *= 0.55 / sepLen;
    }

    if (ped.squeeze !== undefined && ped.squeeze > 0) {
      ped.squeeze -= dt;
      crowdFactor = 1;
    }
    // Yield at the curb before stepping into a crosswalk if a car is approaching.
    // Once on the road, keep going: the cars stop. Whoever waited long enough gets the right of way.
    let yielding = false;
    if (target.cross) {
      if (!ped.crossing) {
        const waited = ped.kerb ?? 0;
        yielding = (waited < 2.6 && this.pedYieldForCar(ped, dirX, dirZ)) || (waited < 9 && this.carOnWay(ped, dirX, dirZ, dist));
        ped.kerb = yielding ? waited + dt : 0;
        if (yielding) ped.stuck = 0;
        if (!yielding) ped.crossing = true;
      } else yielding = (ped.stuck ?? 0) < 4 && this.carOnWay(ped, dirX, dirZ, Math.min(dist, 0.9));
    } else ped.crossing = false;
    // 0.166: Context-aware sidewalk pauses — window-shopping beside shops/parks, rare brief glances elsewhere.
    const pSeed = Math.abs(hashCode(ped.id));
    if (ped.interestAt !== ped.from && this.shown) {
      ped.interestAt = ped.from;
      ped.interest = this.besideShopOrPark(this.shown, ped.from);
    }
    const strolling = !target.cross && !ped.visit && !ped.runner && !ped.leaving && !this.rainyWalk && ped.purpose !== "work" && ped.purpose !== "school";
    const interestYaw = strolling ? ped.interest ?? null : null;
    const pauseCycle = interestYaw !== null ? 16 + (pSeed % 13) : 34 + (pSeed % 23);
    const pauseDur = interestYaw !== null ? 2.8 : 1.5;
    const inPause = strolling && ((this.flightTime + (pSeed % 37)) % pauseCycle) < pauseDur;
    const targetPace = yielding || inPause ? 0 : crowdFactor;
    const rampRate = targetPace < (ped.pace ?? 0) ? 7.5 : 4.2;
    ped.pace = (ped.pace ?? 0.5) + (targetPace - (ped.pace ?? 0.5)) * Math.min(1, dt * rampRate);
    if (ped.pace < 0.015) ped.pace = 0;

    const cadenceWave = 0.94 + 0.08 * Math.sin(this.flightTime * 0.45 + (pSeed % 29));
    const maxSpeed = ped.speed * CELL_SIZE * (ped.paceVar ?? 1) * cadenceWave * (0.7 + this.streetActivity * 0.5) * (this.rainyWalk ? (ped.umbrella !== undefined ? 1.1 : 1.35) : ped.purpose === "work" ? 1.12 : 1);
    const moveStep = maxSpeed * ped.pace * dt;
    if (moveStep > 1e-4) {
      const stepDist = Math.min(dist, moveStep);
      const nx = ped.x + dirX * stepDist + sepX * dt * 1.4;
      const nz = ped.z + dirZ * stepDist + sepZ * dt * 1.4;
      const actualDx = nx - ped.x;
      const actualDz = nz - ped.z;
      const actualDist = Math.hypot(actualDx, actualDz);
      ped.x = nx;
      ped.z = nz;
      ped.walkDist = (ped.walkDist ?? 0) + actualDist;
      ped.walked += actualDist / CELL_SIZE;
      if (actualDist > 0.002) {
        const desiredYaw = Math.atan2(actualDx, actualDz);
        if (ped.moveYaw === undefined) ped.moveYaw = desiredYaw;
        else {
          let diff = desiredYaw - ped.moveYaw;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          ped.moveYaw += diff * Math.min(1, dt * 8.5);
        }
      }
    } else if (inPause && ped.moveYaw !== undefined) {
      if (interestYaw !== null) {
        const lookTarget = interestYaw + Math.sin(this.flightTime * 1.4 + (pSeed % 17)) * 0.28;
        let diff = lookTarget - ped.moveYaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        ped.moveYaw += diff * Math.min(1, dt * 4.5);
      } else {
        ped.moveYaw += Math.sin(this.flightTime * 1.8 + (pSeed % 17)) * 0.35 * dt;
      }
    }

    // Keep ped.t smoothly in sync with cell progress for height interpolation.
    const fromPt = this.point(ped.from);
    const toPt = this.point(ped.to);
    const segX = toPt.x - fromPt.x;
    const segZ = toPt.z - fromPt.z;
    const segLenSq = segX * segX + segZ * segZ || 1;
    ped.t = Math.max(0, Math.min(1, ((ped.x - fromPt.x) * segX + (ped.z - fromPt.z) * segZ) / segLenSq));

    if (Math.hypot(target.x - ped.x, target.z - ped.z) < 0.24) {
      ped.waypoints!.shift();
      if (ped.waypoints!.length === 0) this.advancePed(ped);
    }
  }

  private readonly linksOf = (cell: number): readonly number[] => this.graph.get(cell) ?? [];

  /** Height of the pavement at a spot of this road cell. */
  private paving(cell: number, x: number, z: number): number {
    const city = this.shown!;
    if (!this.roadTilesReady || !isRoad(city, cell)) return this.driveHeight(cell);
    const at = cellCoords(city, cell);
    const w = cellToWorld(city, at.x, at.y);
    return this.roadTop(w.x + Math.max(-4.99, Math.min(4.99, x - w.x)), w.z + Math.max(-4.99, Math.min(4.99, z - w.z)), true) ?? this.driveHeight(cell);
  }

  /** Café tables stand still: laid out again only when something was built. */
  private paintCafes(stamp: string): void {
    if (stamp === this.cafesDrawn) return;
    this.cafesDrawn = stamp;
    const used = [0, 0];
    for (const table of this.streetCrowd.tables) {
      if (used[table.look]! >= 240) continue;
      this.put(this.cafes[table.look]!, used[table.look]!, table.x, this.tableHeight(table), table.z, 1, 1, 1, table.yaw, 0xffffff);
      used[table.look]! += 1;
    }
    this.cafes.forEach((mesh, look) => this.finish(mesh, used[look]!));
  }

  private tableHeight(table: { x: number; z: number }): number {
    return sampleLiveTerrainHeight(this.shown!, table.x, table.z) + 0.05;
  }

  /** The extras around the camera (`streetCrowd.ts`) and the guests of the cafés. */
  private paintStreetCrowd(used: { brollies: number; bags: number; dogs: number }): void {
    const low = this.quality.level === "low";
    let bikes = 0;
    for (const one of this.streetCrowd.people) {
      // There or not there: grown-ups that shrink away look like bearded children
      if (one.grow <= 0.4) continue;
      const y = this.paving(one.cell, one.x, one.z);
      const scale = (one.child ? 1.02 : 1.05 + (one.seed % 14) / 100);
      if (one.kind === "bike") {
        if (bikes < 40) this.put(this.bikes, bikes++, one.x, y, one.z, 1.25, 1.25, 1.25, one.yaw, BIKE_COLORS[one.seed % BIKE_COLORS.length]!);
        const fx = Math.sin(one.yaw);
        const fz = Math.cos(one.yaw);
        this.placePerson(low && !externalPeopleAnimated() ? "low" : "sit", one.x - fx * 0.2, y + 0.52, one.z - fz * 0.2, scale, one.yaw, 0, one.seed, 0);
        continue;
      }
      const resting = one.rest > 0;
      const phase = resting ? this.flightTime * 0.28 + (one.seed % 53) / 53 : one.dist / walkCycleDistance(scale) + (one.seed % 53) / 53;
      this.placePerson(low && !externalPeopleAnimated() ? "low" : resting ? "stand" : one.kind === "run" ? "run" : "walkL", one.x, y, one.z, scale, one.yaw, 0, one.seed, phase, 1, one.child);
      const rx = Math.cos(one.yaw);
      const rz = -Math.sin(one.yaw);
      if (this.rainyWalk && used.brollies < 96) this.put(this.handUmbrellas, used.brollies++, one.x + rx * 0.2 * scale, y + 0.86 * scale, one.z + rz * 0.2 * scale, scale, scale, scale, one.yaw, one.umbrella);
      else if (one.bag !== null && used.bags < 64) this.put(this.shoppingBags, used.bags++, one.x - rx * 0.33 * scale, y + 0.62 * scale, one.z - rz * 0.33 * scale, scale, scale, scale, one.yaw, one.bag);
      if (one.dog !== null && used.dogs < 70) this.put(this.dogs, used.dogs++, one.x + rx * 0.6, y + (resting ? 0 : Math.abs(Math.sin(one.dist * 5)) * 0.04), one.z + rz * 0.6, one.grow, one.grow, one.grow, one.yaw + (resting ? Math.sin(this.flightTime * 1.7 + one.seed) * 0.35 : 0), one.dog);
    }
    this.finish(this.bikes, bikes);
    if (this.rainyWalk || this.bustle < 0.3) return;
    const reach = low ? 62 : 95;
    for (const guest of this.greens.guests) {
      if (Math.abs(guest.x - this.focus.x) > reach || Math.abs(guest.z - this.focus.z) > reach) continue;
      const beat = this.flightTime * 0.55 + (guest.seed % 97) / 9.7;
      const lively = guest.pose === "cheer" || guest.pose === "jump";
      const pose = low && !externalPeopleAnimated() ? "low" : lively && beat % 4 > 1.6 ? "stand" : guest.pose;
      this.placePerson(pose, guest.x, guest.y, guest.z, guest.child ? 1.02 : 1.06, guest.yaw + Math.sin(beat * 0.9) * 0.2, 0, guest.seed, lively ? beat % 1 : beat * 0.4, 1, guest.child);
    }
    for (const table of this.streetCrowd.tables) {
      if (table.guests === 0 || Math.abs(table.x - this.focus.x) > reach || Math.abs(table.z - this.focus.z) > reach) continue;
      const y = this.tableHeight(table);
      for (let k = 0; k < table.guests; k += 1) {
        const side = k === 0 ? -1 : 1;
        const seed = table.seed * 3 + k;
        this.placePerson(low && !externalPeopleAnimated() ? "low" : "sit", table.x + Math.cos(table.yaw) * side * 0.76, y + 0.02, table.z - Math.sin(table.yaw) * side * 0.76, 1.06, table.yaw - side * Math.PI / 2 + Math.sin(this.flightTime * 0.5 + seed) * 0.12, 0, seed, 0);
      }
    }
  }

  private paintPedestrians(): void {
    if (this.externalPeople) {
      for (const key of this.peopleSlot.keys()) this.peopleSlot.set(key, 0);
    } else {
      for (const key of this.personBodySlot.keys()) {
        this.personBodySlot.set(key, 0);
        this.personHeadSlot.set(key, 0);
      }
    }
    this.finish(this.people, 0);
    // Monorail passengers: waiting on the platforms, boarding and leaving the trains (same shared people meshes).
    for (const person of this.trains.passengers(this.focus, this.railPassengers)) {
      this.placePerson(person.walk ? "walkL" : "idle", person.x, person.y, person.z, person.scale, person.rotY, 0xffffff, person.seed, person.phase);
    }
    let smiles = 0;
    let towels = 0;
    let umbrellas = 0;
    const low = this.quality.level === "low";
    const animatedPeople = externalPeopleAnimated();
    const pedEvac = this.stormState?.evacuation ?? 0;
    for (const visitor of this.beachCrowd) {
      if (!this.shown || pedEvac > 0.18) continue;
      const { x, y } = cellCoords(this.shown, visitor.cell);
      const world = cellToWorld(this.shown, x, y);
      const gy = this.heightOf(visitor.cell);
      const scale = (visitor.child ? 1.02 : 1.06) * (low ? 1.0 : visitor.pose === "swim" ? 1.15 : 1.0);
      const pose: PersonPose = low ? "low" : visitor.pose === "lie" ? "lie" : visitor.pose === "sit" ? "sit" : visitor.pose === "swim" ? "swim" : "idle";
      // Some stroll along the waterline and back, swimmers do slow lengths; nobody is nailed to the sand.
      const vSeed = Math.abs(hashCode(visitor.id));
      const stroll = visitor.pose === "idle" && vSeed % 3 !== 0;
      const beat = stroll || visitor.pose === "swim" ? shoreWalk(this.flightTime + (vSeed % 60), stroll ? 5.2 : 7.5, stroll ? 2.6 : 1.8) : null;
      const px = world.x + visitor.ox + (beat ? visitor.sx * beat.at : 0);
      const pz = world.z + visitor.oz + (beat ? visitor.sz * beat.at : 0);
      const py = visitor.pose === "swim"
        ? BOAT_SEA_Y + 0.22 + Math.sin(this.flightTime * 2 + visitor.ox) * 0.08
        : visitor.pose === "lie"
          ? gy + 0.08
          : gy;
      const walking = beat !== null && beat.dir !== 0;
      const turn = walking ? Math.atan2(visitor.sx * beat!.dir, visitor.sz * beat!.dir) : beat ? Math.atan2(visitor.sz, -visitor.sx) : visitor.ox * 0.4;
      const gait = stroll && walking && !low;
      this.placePerson(gait ? "walkL" : pose, px, py, pz, scale, turn, visitor.color, vSeed, gait ? beat!.at / walkCycleDistance(scale) * beat!.dir + 8 : this.flightTime * 0.3 + (vSeed % 97) / 97, 1, visitor.child);
      if (visitor.pose === "lie" && towels < 48) {
        this.put(this.towels, towels, px, gy + 0.05, pz, 1, 1, 1, visitor.ox * 0.2, TOWEL_COLORS[hashCode(visitor.id) % TOWEL_COLORS.length]);
        towels += 1;
      }
      if (!low && (visitor.pose === "sit" || visitor.pose === "lie") && umbrellas < 24 && (hashCode(visitor.id) % 3) !== 0) {
        this.put(this.umbrellas, umbrellas, px + 0.7, gy, pz - 0.45, 1.2, 1.2, 1.2, visitor.ox * 0.15, 0xffffff);
        umbrellas += 1;
      }
      if (visitor.happy && smiles < 80) {
        this.put(this.smileys, smiles, px, py + (pose === "lie" || pose === "swim" ? 0.85 : 2.15 * scale), pz, 1, 1, 1, 0, 0xffffff);
        smiles += 1;
      }
    }
    const raining = this.rainyWalk;
    let brollies = 0;
    let bags = 0;
    let dogs = 0;
    let bubbles = 0;
    for (const ped of this.pedestrians) {
      if (ped.gone || ped.id === this.talkingTo || (ped.visit?.stage === "stay" && ped.visit.hidden)) continue;
      if (pedEvac > 0.05 && (Math.abs(hashCode(ped.id)) % 100) / 100 < pedEvac * 0.94) continue;
      if (ped.with === undefined && !ped.visit && (!ped.waypoints || ped.waypoints.length === 0)) this.placePed(ped);
      const from = this.point(ped.from);
      const to = this.point(ped.to);
      let y = this.roadTop(ped.x, ped.z, true) ?? this.driveHeight(ped.from) + (this.driveHeight(ped.to) - this.driveHeight(ped.from)) * ped.t + 0.1;
      if (ped.visit) {
        // Off the sidewalk: from the kerb onto the plot.
        const road = this.point(ped.visit.road);
        const in01 = Math.max(0, Math.min(1, ((ped.x - road.x) * ped.visit.door.x + (ped.z - road.z) * ped.visit.door.z - 4.6) / 1.2));
        y += (this.heightOf(ped.visit.cell) + 0.06 - y) * in01;
      }
      const hSeed = Math.abs(hashCode(ped.id));
      // 0.147: individualized stature & build per resident (children, shorter/taller adults)
      const statureH = ped.child ? 1.0 + ((hSeed % 13) / 100) : 1.02 + ((hSeed % 16) / 100);
      const buildW = 0.93 + (((hSeed >> 4) % 15) / 100);
      const scale = statureH * (low ? 1.02 : 1.06);
      // Diverse gait styles: joggers/playful kids ("run"), strollers, brisk walkers, relaxed look-around ("stand"), friendly waves ("cheer")
      const isRunner = ped.runner || (raining && ped.umbrella === undefined) || (ped.child && (ped.with !== undefined ? (ped.pace ?? 0) > 0.72 : hSeed % 3 === 0));
      const waiting = (ped.wait !== undefined && ped.wait > 0) || (ped.pace ?? 1) < 0.12;
      let pose: PersonPose | "run" | "jump" | "stand" | "cheer";
      if (low && !animatedPeople) {
        pose = "low";
      } else if (waiting) {
        const socialPhase = (this.flightTime + (hSeed % 17)) % 11;
        // Chatting: a wave as a greeting, now and then a gesture.
        if (ped.mood !== undefined) pose = "cheer";
        else if (ped.chat !== undefined) pose = ped.chat - (ped.wait ?? 0) < 1.2 || (this.flightTime * 0.8 + hSeed) % 5 < 0.9 ? "cheer" : "stand";
        else if (ped.happy && ped.wait !== undefined && ped.wait > 0 && socialPhase < 1.5 && hSeed % 3 === 0) pose = "cheer";
        else pose = hSeed % 2 === 0 ? "stand" : "idle";
      } else {
        pose = isRunner && (ped.pace ?? 1) > 0.65 ? "run" : "walkL";
      }
      let rotY =
        ped.wait !== undefined && ped.wait > 0 && ped.waitYaw !== undefined
          ? ped.waitYaw
          : (ped.moveYaw ?? Math.atan2(to.x - from.x, to.z - from.z));
      // 0.137: smooth turns and a gentle sidestep around the player in "Zu Fuß"; waiting people glance at you.
      let tx = ped.x;
      let tz = ped.z;
      if (this.traveller?.foot) {
        const dx = tx - this.traveller.x;
        const dz = tz - this.traveller.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.2 && d > 1e-3) {
          tx += (dx / d) * (2.2 - d) * 0.6;
          tz += (dz / d) * (2.2 - d) * 0.6;
        }
        if (d < 5 && (waiting || d < 2.5)) rotY = rotY + Math.atan2(Math.sin(Math.atan2(-dx, -dz) - rotY), Math.cos(Math.atan2(-dx, -dz) - rotY)) * (waiting ? 0.8 : 0.35);
      }
      if (ped.vx === undefined || ped.vz === undefined || ped.vh === undefined || Math.hypot(ped.vx - tx, ped.vz - tz) > 4.5) {
        ped.vx = tx;
        ped.vz = tz;
        ped.vh = rotY;
      } else {
        const safeDt = Math.max(0.001, Math.min(0.1, this.frameDt));
        const kp = 1 - Math.exp(-safeDt * 18);
        const kh = 1 - Math.exp(-safeDt * 8.5);
        ped.vx += (tx - ped.vx) * kp;
        ped.vz += (tz - ped.vz) * kp;
        ped.vh += Math.atan2(Math.sin(rotY - ped.vh), Math.cos(rotY - ped.vh)) * kh;
      }
      const walkDist = ped.walkDist ?? ped.walked * CELL_SIZE;
      const bob = low || animatedPeople || waiting ? 0 : Math.abs(Math.sin((walkDist / walkCycleDistance(scale)) * Math.PI * 2)) * 0.065 * scale * (ped.pace ?? 1);
      const cadence = isRunner ? 1.18 : (hSeed % 5 === 0 ? 0.9 : hSeed % 5 === 1 ? 1.08 : 1.0);
      const lookSway = waiting ? Math.sin(this.flightTime * 0.9 + hSeed * 0.7) * 0.24 : 0;
      const stride = waiting
        ? (ped.mood !== undefined ? this.flightTime * (ped.mood === "scold" ? 1.5 : 0.75) : pose === "cheer" ? ((this.flightTime + (hSeed % 17)) % 11) / 1.5 : this.flightTime * 0.28 + (hSeed % 53) / 53)
        : (walkDist / walkCycleDistance(scale)) * cadence + (hSeed % 53) / 53;
      this.placePerson(pose, ped.vx, y + bob, ped.vz, scale, ped.vh + lookSway, 0, ped.look, stride, buildW, ped.child);
      const yaw = ped.vh + lookSway;
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      if (raining && ped.umbrella !== undefined && brollies < 96) {
        this.put(this.handUmbrellas, brollies, ped.vx + rx * 0.2 * scale, y + bob + 0.86 * scale, ped.vz + rz * 0.2 * scale, scale, scale, scale, yaw, ped.umbrella);
        brollies += 1;
        continue; // the canopy hides everything above the head
      }
      if (ped.bag !== undefined && bags < 64) {
        this.put(this.shoppingBags, bags, ped.vx - rx * 0.33 * scale, y + bob + 0.62 * scale, ped.vz - rz * 0.33 * scale, scale, scale, scale, yaw, ped.bag);
        bags += 1;
      }
      if (ped.dog !== undefined && dogs < 40) {
        const trot = waiting ? 0 : Math.abs(Math.sin(walkDist * 5)) * 0.04;
        const nosey = waiting ? Math.sin(this.flightTime * 1.7 + hSeed) * 0.35 : Math.sin(walkDist * 0.8 + hSeed) * 0.12;
        this.put(this.dogs, dogs, ped.vx - rx * 0.62, y + trot, ped.vz - rz * 0.62, 1, 1, 1, ped.vh + nosey, ped.dog);
        dogs += 1;
      }
      if (ped.chat !== undefined && bubbles < 40 && Math.floor(((ped.chat ?? 0) - (ped.wait ?? 0)) / 1.9) % 2 === ped.chatTurn) {
        // Taking turns: while one talks, the other listens.
        this.put(this.talkBubbles, bubbles, ped.vx, y + 2.05 * scale, ped.vz, 1, 1, 1, 0, 0xffffff);
        bubbles += 1;
        continue;
      }
      if (ped.mood === "scold" && bubbles < 40) {
        this.put(this.talkBubbles, bubbles, ped.vx, y + 2.05 * scale, ped.vz, 1, 1, 1, 0, 0xffffff);
        bubbles += 1;
        continue;
      }
      if (ped.happy && (!low || smiles < 6) && smiles < 80) {
        this.put(this.smileys, smiles, ped.vx, y + 2.15 * scale, ped.vz, 1, 1, 1, 0, 0xffffff);
        smiles += 1;
      }
    }
    const used = { brollies, bags, dogs };
    this.paintStreetCrowd(used);
    for (const tourist of this.tourists) {
      const from = this.point(tourist.from);
      const to = this.point(tourist.to);
      // Walk at a natural pace (the way can be long), rest at both ends.
      const span = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      const beat = shoreWalk(this.flightTime + tourist.phase * 5, span / 2, 3.1);
      const u = Math.max(0, Math.min(1, beat.at / span + 0.5));
      const px = from.x + (to.x - from.x) * u;
      const pz = from.z + (to.z - from.z) * u;
      const gy = this.heightOf(tourist.from) + (this.heightOf(tourist.to) - this.heightOf(tourist.from)) * u;
      const scale = tourist.child ? 1.04 : 1.08;
      // Same baked walk frames as the park visitors, also on low (mobile) quality: picking a frame is just another instanced mesh.
      const pose: PersonPose = low && !animatedPeople ? "low" : beat.dir === 0 ? "idle" : "walkL";
      const rotY = Math.atan2(to.x - from.x, to.z - from.z) + (beat.dir < 0 || (beat.dir === 0 && beat.at < 0) ? Math.PI : 0);
      const bob = low || animatedPeople ? 0 : Math.abs(Math.sin(u * Math.PI * 12)) * 0.08 * scale;
      const stride = beat.dir === 0 ? this.flightTime * 0.28 + tourist.phase : (Math.abs(beat.dir > 0 ? u : 1 - u) * span) / walkCycleDistance(scale) + tourist.phase;
      this.placePerson(pose, px, gy + bob, pz, scale, rotY, tourist.color, hashCode(tourist.id), stride, 1, tourist.child);
      if (tourist.happy && smiles < 80) {
        this.put(this.smileys, smiles, px, gy + 2.15 * scale, pz, 1, 1, 1, 0, 0xffffff);
        smiles += 1;
      }
    }
    for (const person of this.ambient.people) {
      const pSeed = Math.abs(Math.round(person.phase * 1000) ^ person.color);
      const stature = person.child ? 1.0 + ((pSeed % 11) / 100) : 1.02 + ((pSeed % 15) / 100);
      const scale = stature * (low ? 1.02 : 1.06);
      const buildW = 0.94 + (((pSeed >> 3) % 13) / 100);
      const waveCycle = (this.flightTime + person.phase * 4) % 13;
      let pose: PersonPose | "run" | "jump" | "stand" | "cheer" = low ? "low" : person.pose;
      if (!low && pose === "idle") {
        if (waveCycle < 1.5 && pSeed % 4 === 0) pose = "cheer";
        else if (pSeed % 2 === 0) pose = "stand";
      }
      const sway = this.externalPeople ? Math.sin(this.flightTime * 0.62 + person.phase) * 0.22 : Math.sin(this.flightTime * 0.6 + person.phase) * 0.35;
      const phase = pose === "cheer" ? waveCycle / 1.5 : this.flightTime * 0.3 + person.phase;
      this.placePerson(pose, person.x, person.y, person.z, scale, person.rotY + sway, person.color, pSeed, phase, buildW, person.child);
    }
    if (this.externalPeople) {
      for (const [key, instances] of this.peopleByKey) {
        const used = this.peopleSlot.get(key) ?? 0;
        this.finish(instances, used);
        instances.visible = used > 0; // 180 frame meshes exist, only the busy ones should cost a draw call
      }
      for (const instances of this.personBodies.values()) this.finish(instances, 0);
      for (const instances of this.personHeads.values()) this.finish(instances, 0);
    } else {
      for (const [key, instances] of this.personBodies) this.finish(instances, this.personBodySlot.get(key) ?? 0);
      for (const [key, instances] of this.personHeads) this.finish(instances, this.personHeadSlot.get(key) ?? 0);
    }
    this.finish(this.towels, this.quality.level === "low" ? 0 : towels);
    this.finish(this.umbrellas, this.quality.level === "low" ? 0 : umbrellas);
    this.finish(this.smileys, smiles);
    this.finish(this.handUmbrellas, used.brollies);
    this.finish(this.shoppingBags, used.bags);
    this.finish(this.dogs, used.dogs);
    this.finish(this.talkBubbles, bubbles);
  }

  /** `phase` = animation cycles (walk stride, idle sway); the frame is picked from the clip, not toggled. */
  private placePerson(pose: PersonPose | "run" | "jump" | "stand" | "cheer", x: number, y: number, z: number, scale: number, rotY: number, cloth: number, seed = cloth, phase = 0, buildW = 1, child = false): void {
    if (this.externalPeople) {
      // Stable look per person — never derive from live x/z or the mesh swaps while walking.
      const variant = civilianVariantFor(seed ^ cloth, child);
      let key = personKey(personFrameKey(pose, phase), variant);
      let mesh = this.peopleByKey.get(key);
      if (!mesh) {
        key = personKey(personIdleKey(), variant);
        mesh = this.peopleByKey.get(key);
      }
      if (!mesh) return;
      const slot = this.peopleSlot.get(key) ?? 0;
      const cap = mesh.instanceMatrix.count;
      if (slot >= cap) return;
      // Quaternius clothes are vertex-colored; keep instance tint white & apply individual stature.
      this.put(mesh, slot, x, y, z, scale * buildW, scale, scale * buildW, rotY, 0xffffff);
      this.peopleSlot.set(key, slot + 1);
      return;
    }
    const fallbackPose: PersonPose = pose === "run" ? "walkL" : (pose === "jump" || pose === "stand" || pose === "cheer") ? "idle" : pose;
    const bodies = this.personBodies.get(fallbackPose);
    const heads = this.personHeads.get(fallbackPose);
    if (!bodies || !heads) return;
    const slot = this.personBodySlot.get(fallbackPose) ?? 0;
    if (slot >= 192) return;
    this.put(bodies, slot, x, y, z, scale * buildW, scale, scale * buildW, rotY, cloth);
    this.put(heads, slot, x, y, z, scale, scale, scale, rotY, 0xffffff);
    this.personBodySlot.set(fallbackPose, slot + 1);
    this.personHeadSlot.set(fallbackPose, slot + 1);
  }

  private lookFade: LookFade | null = null;
  private lookHour = -99;
  private lookPlace = "";
  /** How much rain or snow is in the air, 0..1: it starts and stops gently. */
  private wet = 0;

  private makeLookFade(): LookFade {
    const fade = new LookFade();
    const sky = this.atmosphere.skyMaterial.uniforms;
    fade.color(sky.uZenith.value as THREE.Color, 0.4);
    fade.color(sky.uHorizon.value as THREE.Color, 0.35);
    for (const key of ["uVeil", "uDay", "uHaze", "uGlow", "uGolden", "uTwilight"]) fade.number(sky[key] as { value: number }, "value");
    const sea = this.seaMaterial.uniforms;
    fade.number(sea.uShade as { value: number }, "value");
    for (const key of ["uDeep", "uMid", "uShallow", "uLagoon", "uHorizon"]) fade.color(sea[key]!.value as THREE.Color);
    fade.color(this.hemi.color);
    fade.color(this.hemi.groundColor);
    fade.number(this.hemi, "intensity", 1.65);
    for (const light of [this.sun, this.fill]) {
      fade.color(light.color);
      fade.number(light, "intensity");
    }
    fade.color(this.fog.color);
    const cloud = this.atmosphere.clouds.material as THREE.MeshBasicMaterial;
    fade.color(cloud.color);
    fade.number(cloud, "opacity");
    fade.number(cloud.userData.uSoft as { value: number }, "value");
    fade.add(() => this.dayExposure, (v) => { this.dayExposure = this.renderer.toneMappingExposure = v; });
    return fade;
  }

  private applyClimate(climate: Climate, target: THREE.Vector3, dt: number): void {
    const before = this.climateStamp;
    this.paintClimate(climate, target);
    this.lookFade ??= this.makeLookFade();
    if (this.climateStamp !== before) {
      // Weather fades; another city or a jump in time shows at once
      const place = `${this.shown?.gen?.seed ?? 0}:${this.shown?.gen?.biome ?? ""}`;
      const hours = Math.abs(climate.hour - this.lookHour);
      this.lookFade.aim(place !== this.lookPlace || Math.min(hours, 24 - hours) > 0.3);
      this.lookPlace = place;
      this.lookHour = climate.hour;
    }
    this.lookFade.step(dt, this.stormState?.flash ?? 0);
    this.wet += Math.max(-dt / 7, Math.min(dt / 9, (this.raining ? 1 : 0) - this.wet));
    this.rain.visible = this.wet > 0.01;
    if (!this.rain.visible) this.snowFlakes.visible = this.rainRipples.visible = false;
  }

  private raining = false;

  private paintClimate(climate: Climate, target: THREE.Vector3): void {
    const stormInt = this.stormState?.intensity ?? 0;
    const stormRain = this.stormState?.rain ?? 0;
    const lookClimate = stormInt > 0.12 ? withSky(climate, "storm") : this.weatherOverride ? withSky(climate, this.weatherOverride) : climate;
    this.skyExtra = lookClimate.extra;
    this.streetActivity = lookClimate.streetActivity;
    this.bustle = lifeActivity(lookClimate);
    this.rainyWalk = lookClimate.weather === "rain" && !lookClimate.snowing;
    this.rainyPace = this.rainyWalk ? 0.72 : 1;
    const day = lookClimate.daylight;
    const sunPos = poseSun(lookClimate.hour, target);
    this.sun.position.copy(sunPos);
    this.sun.target.position.copy(target);
    this.sun.target.updateMatrixWorld();
    this.fill.position.set(target.x * 2 - sunPos.x, 36, target.z * 2 - sunPos.z);
    this.fill.target.position.copy(target);
    this.seaMaterial.uniforms.uSunDir.value.copy(sunPos).sub(target).normalize();
    this.atmosphere.sky.position.copy(target);
    this.atmosphere.stars.position.copy(target);
    const biome = this.shown?.gen?.biome ?? "temperate";
    const stamp = `${lookClimate.clock}:${lookClimate.weather}:${lookClimate.extra}:${day.toFixed(2)}:${this.quality.level}:${biome}:${Math.round(stormInt * 20)}:${stormRain > 0.05}`;
    if (stamp === this.climateStamp) return;
    this.climateStamp = stamp;
    const stamped = applyLook(
      lookClimate,
      this.hemi,
      this.sun,
      this.fill,
      this.fog,
      this.atmosphere.skyMaterial,
      this.seaMaterial,
      this.atmosphere.clouds,
      this.atmosphere.stars,
      this.atmosphere.moon,
      this.atmosphere.moonHalo,
      this.atmosphere.sunDisc,
      target,
      this.quality,
      biome,
      stormInt,
    );
    this.nightLit = stamped.nightLit;
    const nightAmt = nightAmount(lookClimate.hour);
    const goldAmt = goldenAmount(lookClimate.hour);
    const rainyAmt = lookClimate.weather === "rain" ? 1 : 0;
    // 0.195: Smoother golden-hour & dusk warmth so lit shopfronts, windows & street pools glow invitingly at evening.
    const duskGlow = Math.min(1, Math.max(nightAmt * 1.58, goldAmt * 0.56, rainyAmt * 0.54));
    this.windowNight.value = this.windowLight = Math.min(1, Math.max(nightAmt * 1.68, goldAmt * 0.46, rainyAmt * 0.6));
    this.glow.uniforms.uGlowNight.value = duskGlow;
    this.fairyLights.setNight(duskGlow);
    this.neonSigns.setNight(duskGlow);
    this.cloudDark = this.quality.clouds && lookClimate.weather === "clear" ? 0.34 * (1 - nightAmt) * (1 - goldAmt * 0.5) : 0;
    this.atmosphere.skyMaterial.uniforms.uAurora.value = lookClimate.weather === "clear" && (this.northern || auroraOn(lookClimate.tick, biome, this.shown)) ? 1 : 0;
    // 0.181: warmer, slightly stronger lamp pools at dusk & night.
    (this.lampPools.material as THREE.MeshBasicMaterial).opacity = 0.84 * duskGlow;
    (this.carCones.material as THREE.MeshBasicMaterial).opacity = 0.66 * duskGlow;
    const plotMat = this.plot.material as THREE.LineBasicMaterial;
    plotMat.opacity = 0.08 * Math.max(0, 1 - nightAmt * 1.45);
    this.plot.visible = nightAmt < 0.7;
    const lakeMat = this.lakes.material as THREE.MeshStandardMaterial;
    lakeMat.color.setHex(0xffffff).lerp(new THREE.Color(0x284672), nightAmt);
    this.outlineMat.opacity = 0.34 * (1 - nightAmt) + 0.15 * nightAmt;
    this.outlineMat.color.set(0x242840).lerp(this.nightOutlineColor, nightAmt);
    this.dayExposure = this.renderer.toneMappingExposure = stamped.exposure;
    this.scene.background = this.atmosphere.skyMaterial.uniforms.uZenith.value;
    this.raining = (lookClimate.weather === "rain" && !lookClimate.snowing) || stormRain > 0.05;
    if (this.bloom) {
      const gold = goldenAmount(lookClimate.hour);
      this.bloom.strength = this.nightLit ? 0.17 : gold > 0.4 ? 0.1 : 0.0;
      this.bloom.radius = this.nightLit ? 0.36 : 0.34;
      this.bloom.threshold = this.nightLit ? 0.9 : 0.92;
      this.bloom.enabled = this.nightLit || gold > 0.4;
    }
    // Keep fog color harmonised with the sky horizon for a seamless distant fade.
    const horizonCol = this.atmosphere.skyMaterial.uniforms.uHorizon.value as THREE.Color;
    if (horizonCol) this.fog.color.lerp(horizonCol, 0.55);
    this.fog.color.lerp(DAY_HAZE, 0.75 * (this.atmosphere.skyMaterial.uniforms.uDay.value as number));
    // 0.303.48: heavy storm greys and darkens the ground-level fog (the render pass resets fog distances above).
    const stormGround = (this.stormState?.intensity ?? 0) * (1 - (this.atmosphere.skyMaterial.uniforms.uNight.value as number));
    if (stormGround > 0.02) {
      const a = Math.min(1, stormGround);
      this.fog.color.lerp(STORM_GROUND_FOG, 0.8 * a);
    }
    if (this.composer) {
      const grade = this.composer.passes.find((p) => (p as ShaderPass).uniforms?.uStorm);
      if (grade) (grade as ShaderPass).uniforms.uStorm.value = Math.max(0, stormGround);
    }
    this.paintLocalLights();
  }

  /**
   * Shadows are drawn again only when they would look different: the view moved on, the sun moved, the city changed.
   * Only the high setting also follows cars and people.
   */
  private refreshShadows(now: number): void {
    const at = this.shadowAt;
    const live = this.quality.shadowEvery > 0 && this.frameIndex % this.quality.shadowEvery === 0;
    const reach = this.shadowReach();
    const target = this.sun.target.position;
    const moved = Math.hypot(target.x - at.x, target.z - at.z) > reach * 0.16 || Math.abs(reach - at.reach) > at.reach * 0.2;
    const sun = Math.round(this.sun.position.y - target.y);
    const changed = at.dirty || sun !== at.sun;
    if (!live && !((moved || changed) && now - at.time > 180)) return;
    if (!this.sun.castShadow) return;
    const cam = this.sun.shadow.camera;
    if (cam.right !== reach) {
      cam.left = cam.bottom = -reach;
      cam.right = cam.top = reach;
      cam.updateProjectionMatrix();
    }
    at.x = target.x;
    at.z = target.z;
    at.reach = reach;
    at.sun = sun;
    at.time = now;
    at.dirty = false;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private readonly shadowAt = { x: 1e9, z: 1e9, reach: 1, sun: -1, time: 0, dirty: true };

  /** Half width of the shadowed square: close up it is small and crisp. */
  private shadowReach(): number {
    const near = this.camPos.distanceTo(this.sun.target.position);
    return Math.round(Math.max(90, Math.min(380, near * 1.05)) / 10) * 10;
  }

  private configureSunShadow(): void {
    this.sun.castShadow = this.quality.shadows;
    if (!this.quality.shadows) return;
    this.sun.shadow.mapSize.set(this.quality.shadowMap, this.quality.shadowMap);
    this.sun.shadow.camera.near = 8;
    this.sun.shadow.camera.far = 720;
    this.sun.shadow.camera.left = -240;
    this.sun.shadow.camera.right = 240;
    this.sun.shadow.camera.top = 240;
    this.sun.shadow.camera.bottom = -240;
    this.sun.shadow.bias = -0.00045;
    this.sun.shadow.normalBias = 0.38;
    this.sun.shadow.radius = 2.2;
    this.shadowAt.dirty = true;
  }

  private applyShadowFlags(): void {
    const on = this.quality.shadows;
    this.ground.receiveShadow = on;
    this.terrainChunks.setReceiveShadow(on);
    // 0.170: Only vertical/elevated structures cast shadows; flat roads, decals & grass tufts only receive (or skip) shadows.
    const castAndReceive = [
      this.buildings, this.roofs,
      this.services, this.poles, this.people, this.planes, this.lampPoles,
      this.cargoBoats, this.fishBoats, this.ferryBoats, this.sailBoats, this.planesGrounded, this.cranes, this.wheelRims,
      this.yardHedges, this.yardFences,
      this.backyardTables, this.backyardTrees, this.backyardSheds, this.backyardGrills,
      this.upgradePavilions, this.upgradeGarages, this.upgradeGreenhouses, this.upgradeSitesP1, this.upgradeSitesP2, this.upgradeSitesP3,
      this.shorePiers,
    ];
    for (const mesh of castAndReceive) {
      mesh.castShadow = on;
      mesh.receiveShadow = on;
    }
    const receiveOnly = [
      this.curbs, this.asphalt, this.corners, this.cornerCurbs,
      this.pipeMesh, this.stones, this.yardFlowers,
      this.backyardPatios, this.backyardBeds,
      this.upgradePools, this.upgradeSolars,
    ];
    for (const mesh of receiveOnly) {
      mesh.castShadow = false;
      mesh.receiveShadow = on;
    }
    this.tufts.castShadow = false;
    this.tufts.receiveShadow = false;
    for (const mesh of this.carMeshes.values()) {
      mesh.castShadow = false;
      mesh.receiveShadow = on;
    }
    for (const mesh of this.rockMeshes.values()) {
      mesh.castShadow = false;
      mesh.receiveShadow = on;
    }
    for (const mesh of this.shadowCasters) {
      mesh.castShadow = on;
      mesh.receiveShadow = on;
    }
    this.trains.setShadows(on);
  }

  private rebuildComposer(): void {
    this.bloom?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.composerTarget = null;
    this.composer = null;
    this.bloom = null;
    this.renderPass = null;
    if (!this.quality.bloom) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    const pr = this.pixelRatio();
    // 0.166: 4x WebGL2 MSAA HalfFloat render target so post-processing preserves hardware anti-aliasing!
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.round(size.x * pr)),
      Math.max(1, Math.round(size.y * pr)),
      {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        samples: this.renderer.capabilities.isWebGL2 ? 4 : 0,
      },
    );
    const composer = new EffectComposer(this.renderer, rt);
    const pass = new RenderPass(this.scene, new THREE.PerspectiveCamera());
    composer.addPass(pass);
    const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(size.x, 1), Math.max(size.y, 1)), 0.16, 0.52, 0.82);
    guardBloom(bloom);
    composer.addPass(bloom);
    composer.addPass(new ShaderPass(COLOR_GRADE));
    composer.addPass(new OutputPass());
    composer.setPixelRatio(pr);
    if (size.x > 0 && size.y > 0) composer.setSize(size.x, size.y);
    this.composerTarget = rt;
    this.composer = composer;
    this.bloom = bloom;
    this.renderPass = pass;
  }

  /**
   * 0.138.1: one light map for the night: powered lamps give wide pools, lit buildings warm their block,
   * hubs (airport, harbour) whole districts. Unbuilt land gets nothing and stays dark for contrast.
   */
  private paintGlowMap(city: CityState): void {
    const pad = 3;
    const cells = Math.max(city.width, city.height) + pad * 2;
    const span = cells * CELL_SIZE;
    const texPerCell = this.quality.level === "low" ? 1.5 : 2;
    this.glow.begin((-city.width / 2 - pad) * CELL_SIZE, (-city.height / 2 - pad) * CELL_SIZE, span, cells * texPerCell);
    const count = city.width * city.height;
    for (let index = 0; index < count; index += 1) {
      const service = city.services[index];
      // 0.143: the Erlebnispark glows warm and wide over its whole lot at night (a city highlight).
      if (service === ServiceKind.Tierpark || service === ServiceKind.TierparkPart) {
        const at = cellToWorld(city, index % city.width, Math.floor(index / city.width));
        if (service === ServiceKind.Tierpark) this.glow.splat(at.x, at.z, 40, 1.7);
        else this.glow.splat(at.x, at.z, 18, 0.85);
        continue;
      }
      if (isRoad(city, index) && isBridge(city, index)) {
        const bx = index % city.width;
        const by = Math.floor(index / city.width);
        if (((bx + by) & 1) === 0) {
          const at = cellToWorld(city, bx, by);
          this.glow.splat(at.x, at.z, 15, 0.72);
        }
        continue;
      }
      if (service === ServiceKind.Seaworld) {
        const at = cellToWorld(city, index % city.width, Math.floor(index / city.width));
        this.glow.splat(at.x, at.z, 40, 1.5, QUARTER_TINTS.water, 2);
        continue;
      }
      if ((city.utility[index] & POWER_BIT) === 0 && !(service === ServiceKind.Lamp && lampHasPower(city, index))) continue;
      const level = city.levels[index];
      if (service === ServiceKind.None && level <= 0) continue;
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      if (service === ServiceKind.Lamp) this.glow.splat(world.x, world.z, 17.5, 1.2);
      // Four flood lights on their masts and the sum of them in the middle
      else if (service === ServiceKind.Skatepark) {
        const { x0, z0, x1, z1 } = skateSite(city, index).bounds;
        const [cx, cz] = [world.x + 5, world.z + 5];
        for (const dx of [x0 + 8, x1 - 8]) for (const dz of [z0 + 8, z1 - 8]) this.glow.splat(cx + dx, cz + dz, 24, 1.15);
        for (let dx = x0 + 20; dx < x1 - 10; dx += 20) for (let dz = z0 + 20; dz < z1 - 10; dz += 20) this.glow.splat(cx + dx, cz + dz, 24, 1.15);
      }
      else if (service === ServiceKind.SkateparkPart || service === ServiceKind.SeaworldPart || isDeco(service)) continue;
      else if (service === ServiceKind.Airport || service === ServiceKind.Harbor) this.glow.splat(world.x, world.z, 29, 1.3, QUARTER_TINTS.cool);
      else if (service === ServiceKind.Wheel || service === ServiceKind.CityHall || service === ServiceKind.Tower) this.glow.splat(world.x, world.z, 24, 1.05);
      else if (service !== ServiceKind.None) this.glow.splat(world.x, world.z, 14.5, 0.64);
      else if (city.zones[index] === Zone.Commercial) this.glow.splat(world.x, world.z, 13 + Math.min(level, 6) * 1.5, 0.4 + Math.min(level, 6) * 0.13, neonAt(x, y), 3.2);
      else if (city.zones[index] === Zone.Industrial) this.glow.splat(world.x, world.z, 10.8 + Math.min(level, 6) * 1.18, 0.25 + Math.min(level, 6) * 0.09, QUARTER_TINTS.cool, 1.6);
      else this.glow.splat(world.x, world.z, 10.8 + Math.min(level, 6) * 1.18, 0.25 + Math.min(level, 6) * 0.09);
    }
    this.glow.end();
  }

  /** Built lamps + powered buildings add a warm night glow; the map itself stays readable. */
  private paintLocalLights(): void {
    if (!this.shown) {
      this.finish(this.lampPoles, 0);
      for (const mesh of this.otherLamps) this.finish(mesh, 0);
      this.finish(this.streetLamps, 0);
      this.finish(this.nightGlows, 0);
      this.finish(this.lampPools, 0);
      return;
    }
    let pools = 0;
    const city = this.shown;
    const count = city.width * city.height;
    // The shown city is updated in place: rebuild the light map only when lit cells change.
    let glowSig = count;
    for (let index = 0; index < count; index += 1) {
      if ((city.utility[index] & POWER_BIT) === 0 && city.services[index] !== ServiceKind.Lamp && city.services[index] !== ServiceKind.Seaworld) continue;
      glowSig = (glowSig * 31 + index * 7 + (city.roads[index]! >> 6) * 57 + city.services[index] * 131 + city.levels[index]) | 0;
    }
    if (glowSig !== this.glowSig) {
      this.glowSig = glowSig;
      this.paintGlowMap(city);
      this.fairyLights.build(city, (x, z) => cityGroundY(city, x, z));
      this.neonSigns.build(city);
    }
    let poles = 0;
    const extra = [0, 0];
    let bulbs = 0;
    let glows = 0;
    for (let index = 0; index < count; index += 1) {
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      if (city.services[index] === ServiceKind.Lamp || avenueLantern(city, index)) {
        const onRoad = isRoad(city, index);
        const powered = lampHasPower(city, index);
        // 0.161.1: Lanterns NEVER stand on asphalt/lanes — on road cells place strictly on the outer sidewalk/verge (±4.52, clear of ±3.9 asphalt and +4.72 utility poles).
        let ox = 0;
        let oz = 0;
        if (onRoad) {
          const roadMask = city.roads[index] & 0b1111;
          const roadNS = (roadMask & 0b0101) !== 0;
          const roadEW = (roadMask & 0b1010) !== 0;
          const verge = 4.52;
          if (roadNS && roadEW) {
            ox = -verge;
            oz = -verge;
          } else if (roadEW) {
            oz = -verge;
          } else if (roadNS) {
            ox = -verge;
          } else {
            ox = -verge;
            oz = -verge;
          }
        }
        const px = world.x + ox;
        const pz = world.z + oz;
        const crest = onRoad
          ? Math.max(cityGroundY(city, px, pz), roadSurfaceAt(roadCellCorners(city, x, y), ox, oz) - 0.08)
          : this.heightOf(index) + 0.02;
        const kind = city.services[index] === ServiceKind.Lamp ? 2 : roadLamp(city, index);
        // The arm reaches over the street
        const [inX, inZ] = kind === 4 ? [-Math.sign(ox), -Math.sign(oz)] : [0, 0];
        const inLong = Math.hypot(inX, inZ) || 1;
        if (kind > 2) {
          const other = this.otherLamps[kind - 3]!;
          growInstances(other, extra[kind - 3]!);
          this.put(other, extra[kind - 3]!, px, crest, pz, 1, 1, 1, kind === 4 ? Math.atan2(inX, inZ) : 0, 0xffffff);
          extra[kind - 3]! += 1;
        } else {
          growInstances(this.lampPoles, poles);
          this.put(this.lampPoles, poles, px, crest + 2.1, pz, 1, 4.2, 1, 0, 0xffffff);
          poles += 1;
        }
        {
          growInstances(this.streetLamps, bulbs);
          // 0.137: powered lamps glow bright and warm at night; unpowered ones stay dark grey.
          const lit = powered && this.nightLit;
          const s = (lit ? 0.76 : 0.7) * (kind === 3 ? 0.62 : 1);
          this.put(this.streetLamps, bulbs, px + (inX / inLong) * 1.55, crest + (kind === 3 ? 4.05 : kind === 4 ? 5.17 : 4.35), pz + (inZ / inLong) * 1.55, s, kind === 4 ? s * 0.3 : s, s, 0, lit ? 0xffe6ae : powered ? 0xf3c57c : 0x5b4c58);
          bulbs += 1;
        }
        if (this.nightLit && powered && glows + 1 < 700) {
          this.put(this.nightGlows, glows, px, crest + 3.2, pz, 5.5, 5.5, 5.5, 0, 0xffc070);
          glows += 1;
        }
        if (this.nightLit && powered && pools < 400) {
          this.putPool(city, pools, px - ox * 0.5, crest + 0.12, pz - oz * 0.5, 28, 28, 0xffae4a);
          pools += 1;
        }
      }
      // 0.155: Warm glowing bridge lanterns along every 2nd bridge span
      if (isRoad(city, index) && isBridge(city, index) && ((x + y) & 1) === 0) {
        const mask = city.roads[index] & 0b1111;
        const corners = roadCellCorners(city, x, y);
        const edge = CELL_SIZE * 0.46;
        const openSides = [
          { bit: 1, dx: 0, dz: -1 },
          { bit: 2, dx: 1, dz: 0 },
          { bit: 4, dx: 0, dz: 1 },
          { bit: 8, dx: -1, dz: 0 },
        ];
        for (const side of openSides) {
          if ((mask & side.bit) !== 0) continue;
          const lx = side.dx * edge;
          const lz = side.dz * edge;
          const sy = roadSurfaceAt(corners, lx, lz);
          if (bulbs < 400) {
            const s = this.nightLit ? 0.76 : 0.62;
            this.put(this.streetLamps, bulbs, world.x + lx, sy + 2.98, world.z + lz, s, s, s, 0, this.nightLit ? 0xffe6ae : 0xf3c57c);
            bulbs += 1;
          }
          if (this.nightLit && glows < 698) {
            this.put(this.nightGlows, glows, world.x + lx, sy + 2.8, world.z + lz, 3.8, 3.8, 3.8, 0, 0xffc872);
            glows += 1;
          }
        }
        if (this.nightLit && pools < 538) {
          const cy = roadSurfaceAt(corners, 0, 0);
          this.putPool(city, pools, world.x, cy + 0.14, world.z, 15, 15, 0xffb85c);
          pools += 1;
        }
      }
      if (!this.nightLit) continue;
      // 0.143 + 0.155: Erlebnispark at night: festoon of warm and coloured bulbs around the lot,
      // illuminated Parkschild entrance archway, halo over the Riesenrad and wide golden ground pool.
      if (city.services[index] === ServiceKind.Tierpark) {
        const base = this.heightOf(index);
        const big = isBigTierpark(city, index);
        const r = big ? CELL_SIZE * 1.35 : CELL_SIZE * 0.6;
        const n = big ? 18 : 8;
        const tints = [0xffd27a, 0xff9a5a, 0xffe6a8, 0xff7a6a, 0xffc070, 0x9fd8ff];
        for (let k = 0; k < n && glows < 690; k += 1) {
          const a = (k / n) * Math.PI * 2;
          this.put(this.nightGlows, glows, world.x + Math.cos(a) * r, base + 2.6 + (k % 2) * 0.5, world.z + Math.sin(a) * r, 3.4, 3.4, 3.4, 0, tints[k % tints.length]);
          glows += 1;
        }
        // Dedicated warm entrance archway illumination oriented toward the road
        if (big && glows + 3 < 698) {
          const side = tierparkRoadSide(city, index) ?? { dx: 0, dy: 1 };
          const gx = world.x + side.dx * 13.8;
          const gz = world.z + side.dy * 13.8;
          const tx = -side.dy;
          const tz = side.dx;
          for (const off of [-4.6, 0, 4.6]) {
            this.put(this.nightGlows, glows, gx + tx * off, base + 9.2, gz + tz * off, 4.8, 4.4, 4.8, 0, 0xffe096);
            glows += 1;
          }
          if (pools < 538) {
            this.putPool(city, pools, gx, base + 0.16, gz, 24, 24, 0xffc468);
            pools += 1;
          }
        }
        if (glows < 698) {
          this.put(this.nightGlows, glows, world.x, base + (big ? 9 : 5), world.z, big ? 16 : 9, big ? 12 : 7, big ? 16 : 9, 0, 0x7a6848);
          glows += 1;
          this.put(this.nightGlows, glows, world.x, base + 3.4, world.z, big ? 12 : 7, 4, big ? 12 : 7, 0, 0x6e5430);
          glows += 1;
        }
        if (pools < 538) {
          this.putPool(city, pools, world.x, base + 0.15, world.z, big ? 44 : 22, big ? 44 : 22, 0xffb85a);
          pools += 1;
        }
        continue;
      }
      const building = city.levels[index] > 0 || (city.services[index] !== ServiceKind.None && city.services[index] !== ServiceKind.Lamp && city.services[index] !== ServiceKind.TierparkPart && city.services[index] !== ServiceKind.AirportPart && city.services[index] !== ServiceKind.Skatepark && city.services[index] !== ServiceKind.SkateparkPart && city.services[index] !== ServiceKind.SeaworldPart && !isDeco(city.services[index]));
      if (!building) continue;
      if ((city.utility[index] & POWER_BIT) === 0) continue;
      if (glows >= 700) continue;
      const sk = city.services[index];
      const baseH = this.heightOf(index);
      if (sk === ServiceKind.Harbor) {
        const dir = waterDir(city, x, y);
        const facing = Math.atan2(dir.dx, dir.dy);
        const hx = world.x + dir.dx * HARBOR_SEA_PUSH;
        const hz = world.z + dir.dy * HARBOR_SEA_PUSH;
        const cs = Math.cos(facing);
        const sn = Math.sin(facing);
        // Warm harbor lanterns along quay & pier + lighthouse lantern room
        const harborLights: readonly [number, number, number, number, number][] = [
          [3.45, 5.4, -0.55, 5.2, 0xffe6a0],  // Lighthouse lantern room
          [-4.2, 3.05, 1.45, 3.8, 0xffc872],  // Quay west lantern
          [4.2, 3.05, 1.45, 3.8, 0xffc872],   // Quay east lantern
          [-2.35, 3.05, 8.6, 3.6, 0xffc872],  // Pier mid lantern
          [2.35, 3.05, 11.4, 3.6, 0xffc872],  // Pier head lantern
        ];
        for (const [lx, ly, lz, rad, col] of harborLights) {
          if (glows >= 700) break;
          const gx = hx + lx * cs + lz * sn;
          const gz = hz - lx * sn + lz * cs;
          this.put(this.nightGlows, glows++, gx, baseH + ly, gz, rad, rad * 0.85, rad, 0, col);
        }
        if (pools < 540) {
          this.putPool(city, pools++, hx, baseH + 0.16, hz, 26, 26, 0xffd288);
        }
        continue;
      }
      if (sk === ServiceKind.Airport) {
        const bigAir = isBigAirport(city, index);
        const cz = world.z + (bigAir ? CELL_SIZE * 0.5 : 0);
        const airportLights: readonly [number, number, number, number, number][] = bigAir
          ? [
              [-5.4, 2.2, 7.0, 7.6, 0xffe098],    // Terminal departure hall
              [2.0, 6.3, 7.0, 4.4, 0xffe8b4],     // ATC glass control cab
              [-13.85, 0.55, -5.4, 3.2, 0x48f084], // Green runway threshold
              [13.85, 0.55, -5.4, 3.2, 0xff5242],  // Red runway end
              [-14.22, 0.55, -5.4, 3.4, 0xfff0c0], // West approach light bar
            ]
          : [
              [-1.6, 1.6, 3.0, 4.5, 0xffe098],
              [2.4, 4.0, 3.0, 3.0, 0xffe8b4],
            ];
        for (const [lx, ly, lz, rad, col] of airportLights) {
          if (glows >= 700) break;
          this.put(this.nightGlows, glows++, world.x + lx, baseH + ly, cz + lz, rad, rad * 0.6, rad, 0, col);
        }
        if (pools < 540) {
          this.putPool(city, pools++, world.x, baseH + 0.16, cz, bigAir ? 32 : 14, bigAir ? 22 : 14, 0xffe2a4);
        }
        continue;
      }
      // Ordinary houses glow through their windows and the light on the ground, a halo in the walls adds nothing
      if (pools < 540 && city.levels[index] >= 3) {
        this.putPool(city, pools, world.x, baseH + 0.14, world.z, 12, 12, 0xffc66e);
        pools += 1;
      }
    }
    this.finish(this.lampPools, pools);
    this.finish(this.lampPoles, poles);
    this.otherLamps.forEach((mesh, i) => this.finish(mesh, extra[i]!));
    this.finish(this.streetLamps, bulbs);
    this.finish(this.nightGlows, glows);
  }

  /** 0.207: Expose current valley rain vs. mountain snow particle counts for diagnostics. */
  precipitationStats(): { rain: number; snow: number; active: boolean } {
    return { rain: this.precipRainShown, snow: this.precipSnowShown, active: this.rain.visible };
  }

  setPeerFigure(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    this.peerFigures.set(pose, avatar);
  }

  removePeerFigure(playerId: string): void {
    this.peerFigures.remove(playerId);
    this.gardens.away(playerId);
  }

  private readonly seasonFall = new SeasonFall();
  private readonly fallMid = new THREE.Vector3();
  readonly seasonDecor = new SeasonDecor();
  private readonly avenues: AvenueLayer;
  private readonly dirtPaths = new DirtPathLayer();
  private readonly parkingGates = new ParkingGates();
  readonly fences = new FenceLayer();
  readonly gardens = new GardenLayer((cell) => {
    const op = this.staticCellOps[cell]?.find((entry) => entry.t === "model" && entry.key.startsWith("own"));
    return op?.t === "model" ? op.rotY : null;
  });
  /** Changes with houses and roads. */
  houses = "";
  /** The land follows the calendar; leaves, petals or snow fall around the player. */
  private updateSeason(dt: number, tick: number, climate: Climate, target: THREE.Vector3): void {
    const mix = viewSeasonMix(tick);
    setSeasonLook(mix);
    const kind = climate.snowing ? 2 : mix.autumn > mix.spring ? 1 : 0;
    const amount = climate.snowing ? 1 : kind === 1 ? mix.autumn * 0.16 : mix.spring * 0.12;
    const fall = this.seasonFall;
    if (!this.seasonDecor.group.parent) this.scene.add(this.seasonDecor.group);
    if (this.shown && this.houses) this.seasonDecor.sync(this.shown, viewSeason(tick).id, this.houses);
    this.seasonDecor.update(this.flightTime, this.camPos, this.camPos.distanceTo(target));
    if (!fall.mesh.parent) this.scene.add(fall.mesh);
    // Between the camera and what it looks at, on foot right around the head
    const away = this.camPos.distanceTo(target);
    this.fallMid.copy(target).sub(this.camPos).multiplyScalar(away < 26 ? 0 : 19 / away).add(this.camPos);
    fall.update(dt, this.fallMid, this.wind.uniforms.uWindDir.value, kind, climate.weather === "rain" && !climate.snowing ? 0 : amount, 0.35 + 0.65 * (1 - nightAmount(climate.hour)), away < 180);
  }

  private updateRain(dt: number, target: THREE.Vector3, _climate: Climate): void {
    if (!this.rain.visible) {
      this.rainRipples.visible = false;
      this.snowFlakes.visible = false;
      this.precipRainShown = 0;
      this.precipSnowShown = 0;
      return;
    }
    const city = this.shown;
    const snowLine = snowLineOf(city?.gen);
    this.rain.position.set(target.x, 0, target.z);
    this.snowFlakes.position.set(target.x, 0, target.z);
    let rainShown = 0;
    const sWind = this.stormState?.wind ?? 1;
    const sRainBoost = 1 + (this.stormState?.rain ?? 0) * 0.85;
    const wd = this.wind.uniforms.uWindDir.value;
    const slantX = sWind > 1.1 ? wd.x * 0.34 * sWind : 0.22;
    const slantZ = sWind > 1.1 ? wd.y * 0.34 * sWind : 0.12;
    for (let i = 0; i < this.rainDrops.length; i += 1) {
      const d = this.rainDrops[i]!;
      const drop = d.speed * sRainBoost * dt;
      d.x += drop * slantX;
      d.y -= drop;
      d.z += drop * slantZ;
      if (d.y < 0) {
        d.y = 36 + Math.random() * 14;
        d.x = (Math.random() - 0.5) * 92;
        d.z = (Math.random() - 0.5) * 92;
      }
      const gh = city ? sampleLiveTerrainHeight(city, target.x + d.x, target.z + d.z) : 0;
      if (gh >= snowLine || i >= this.wet * this.rainDrops.length) {
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
      } else {
        this.dummy.position.set(d.x, d.y, d.z);
        this.dummy.rotation.set(-0.14, 0, 0.24);
        this.dummy.scale.set(1, d.len, 1);
        rainShown += 1;
      }
      this.dummy.updateMatrix();
      this.rain.setMatrixAt(i, this.dummy.matrix);
    }
    this.rain.instanceMatrix.needsUpdate = true;

    // 0.207: Snowflakes fall simultaneously above the snow line
    this.snowFlakes.visible = true;
    let snowShown = 0;
    const swayT = this.flightTime * 1.4;
    for (let i = 0; i < this.snowDrops.length; i += 1) {
      const s = this.snowDrops[i]!;
      s.y -= s.speed * dt;
      s.x += Math.sin(swayT + s.phase) * 2.1 * dt;
      s.z += Math.cos(swayT * 0.8 + s.phase) * 1.4 * dt;
      const gh = city ? sampleLiveTerrainHeight(city, target.x + s.x, target.z + s.z) : 0;
      if (s.y < Math.max(gh + 0.2, snowLine - 0.4)) {
        s.y = Math.max(gh, snowLine) + 12 + Math.random() * 24;
        s.x = (Math.random() - 0.5) * 96;
        s.z = (Math.random() - 0.5) * 96;
      }
      // 0.209: Snow falls ONLY over real high-elevation terrain above the snowline (never in lowlands).
      if (gh >= snowLine - 0.35 && i < this.wet * this.snowDrops.length) {
        this.dummy.position.set(s.x, Math.max(gh + 0.3, s.y), s.z);
        this.dummy.rotation.set(swayT + s.phase, swayT * 0.7, 0);
        this.dummy.scale.setScalar(s.size);
        snowShown += 1;
      } else {
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
      }
      this.dummy.updateMatrix();
      this.snowFlakes.setMatrixAt(i, this.dummy.matrix);
    }
    this.snowFlakes.instanceMatrix.needsUpdate = true;
    this.precipRainShown = rainShown;
    this.precipSnowShown = snowShown;

    // Pooled raindrop splash rings on water & wet roads around camera target (1 draw call, zero allocs)
    if (!city) {
      this.rainRipples.visible = false;
      return;
    }
    this.rainRipples.visible = true;
    let shown = 0;
    for (let i = 0; i < this.ripplePool.length; i += 1) {
      const r = this.ripplePool[i]!;
      if (i >= this.wet * this.ripplePool.length) break;
      r.age += dt;
      if (r.age >= r.maxAge || r.y < -10) {
        r.age = 0;
        r.maxAge = 0.48 + Math.random() * 0.42;
        r.maxScale = 1.05 + Math.random() * 0.8;
        let placed = false;
        for (let tries = 0; tries < 8; tries += 1) {
          const wx = target.x + (Math.random() - 0.5) * 84;
          const wz = target.z + (Math.random() - 0.5) * 84;
          const gx = Math.floor(wx / CELL_SIZE + city.width / 2);
          const gy = Math.floor(wz / CELL_SIZE + city.height / 2);
          if (gx < 0 || gy < 0 || gx >= city.width || gy >= city.height) {
            r.x = wx;
            r.y = 0.1;
            r.z = wz;
            placed = true;
            break;
          }
          const cell = gy * city.width + gx;
          if (isWater(city, cell)) {
            r.x = wx;
            r.y = Math.max(0.18, this.heightOf(cell) + 0.22);
            r.z = wz;
            placed = true;
            break;
          }
          if (isRoad(city, cell)) {
            r.x = wx;
            r.y = this.heightOf(cell) + 0.26;
            r.z = wz;
            placed = true;
            break;
          }
        }
        if (!placed) r.y = -99;
      }
      if (r.y < -10) continue;
      const t = r.age / r.maxAge;
      const fade = Math.sin(t * Math.PI);
      const sc = (0.18 + t * r.maxScale) * (0.4 + 0.6 * fade);
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.rainRipples.setMatrixAt(shown, this.dummy.matrix);
      shown += 1;
    }
    this.rainRipples.count = shown;
    this.rainRipples.instanceMatrix.needsUpdate = true;
  }

  private syncFlights(city: CityState): void {
    const airports: number[] = [];
    for (let index = 0; index < city.services.length; index += 1) {
      if (city.services[index] === ServiceKind.Airport) airports.push(index);
    }
    const kept = new Map(this.flights.map((flight) => [`${flight.cell}:${flight.phase}`, flight]));
    this.flights = [];
    for (const cell of airports) {
      for (const phase of [0, 11.5]) {
        const key = `${cell}:${phase}`;
        this.flights.push(kept.get(key) ?? { cell, phase, x: 0, y: 0, z: 0, rotY: 0 });
      }
      this.flights.push(kept.get(`${cell}:park`) ?? { cell, phase: 0, parked: true, x: 0, y: 0, z: 0, rotY: 0 });
    }
    if (this.flights.length === 0) {
      this.finish(this.planes, 0);
      this.finish(this.planesGrounded, 0);
      this.finish(this.planeNavLights, 0);
    }
  }

  /** Fahrplan der Häfen: neu geplant wird nur, wenn sich Häfen, Einwohner-Stufe oder die Küste geändert haben. */
  private syncBoats(city: CityState): void {
    if (this.boatRev === city.revision && this.boatLevel === this.quality.level) return;
    this.boatRev = city.revision;
    this.boatLevel = this.quality.level;
    const harbors: number[] = [];
    for (let index = 0; index < city.services.length; index += 1) {
      if (city.services[index] === ServiceKind.Harbor) harbors.push(index);
    }
    const low = this.quality.level === "low";
    const busy = Math.min(3, Math.floor(this.population / 900));
    const wish = { freighters: 1, ferries: low ? 0 : 1, fishers: low ? 1 : (this.quality.level === "medium" ? 1 : 2) + busy, sailors: low ? 1 : 2 };
    const key = `${city.width}:${city.gen?.seed}:${harbors.join()}:${Object.values(wish).join()}`;
    if (key !== this.boatKey || !this.boats.every((boat) => routeOnWater(city, boat.route, boat.kind))) {
      this.boatKey = key;
      this.seaLanes = [];
      const reefs = findSurfSpots(city).map((spot) => ({ x: spot.originX, z: spot.originZ }));
      this.boats = harbors.flatMap((cell) => planHarbor(city, cell, wish, this.seaLanes, reefs));
      this.buildingAnim.keepSeaLanes(this.seaLanes, reefs);
    }
    this.syncOffshoreSails(city);
    if (this.boats.length === 0) this.paintBoats(0);
  }

  private paintBoats(dt = 0.016): void {
    if (!this.shown) {
      this.finish(this.cargoBoats, 0);
      this.finish(this.fishBoats, 0);
      this.finish(this.ferryBoats, 0);
      this.finish(this.sailBoats, 0);
      this.finish(this.wakes, 0);
      this.finish(this.harborWakeRings, 0);
      this.finish(this.boatNavLights, 0);
      return;
    }
    let cargo = 0;
    let fish = 0;
    let ferry = 0;
    let sail = 0;
    let wakes = 0;
    let navLights = 0;
    const low = this.quality.level === "low";
    const navGlow = Math.max(0, Math.min(1, (this.lastNightAmt - 0.14) / 0.55));
    this.harborWakeTimer += dt;
    const spawnWake = !low && this.harborWakeTimer >= 0.22;
    if (spawnWake) this.harborWakeTimer = 0;
    let spots = 0;
    this.boatSpots.length = this.boats.length;

    for (const boat of this.boats) {
      const pose = boatAt(boat, this.flightTime, this.boatPose);
      const spot = (this.boatSpots[spots] ??= { x: 0, z: 0 });
      spot.x = pose.x;
      spot.z = pose.z;
      spots += 1;
      const swell = this.flightTime + boat.wobble * 1.3;
      const lively = 0.45 + Math.min(1, Math.abs(pose.speed) / 4) * 0.55;
      const y = BOAT_SEA_Y + (Math.sin(swell * 1.75) * 0.09 + Math.sin(swell * 0.95) * 0.03) * lively;
      const pitch = Math.sin(swell * 1.35) * 0.05 * lively;
      const roll = Math.cos(swell * 1.08) * 0.06 * lively + (boat.kind === "sail" ? 0.08 : 0);
      const mesh =
        boat.kind === "cargo" ? this.cargoBoats
        : boat.kind === "fish" ? this.fishBoats
        : boat.kind === "sail" ? this.sailBoats
        : this.ferryBoats;
      const slot =
        boat.kind === "cargo" ? cargo
        : boat.kind === "fish" ? fish
        : boat.kind === "sail" ? sail
        : ferry;
      const cap = boat.kind === "ferry" ? 12 : 16;
      if (slot >= cap) continue;
      const scale =
        boat.kind === "cargo" ? 1.52
        : boat.kind === "ferry" ? 1.2
        : boat.kind === "sail" ? 1.05
        : 0.92;
      this.putEuler(mesh, slot, pose.x, y + this.surfWaves.liftAt(pose.x, pose.z), pose.z, scale, scale, scale, pitch, pose.rot, roll, 0xffffff);
      if (boat.kind === "cargo") cargo += 1;
      else if (boat.kind === "fish") fish += 1;
      else if (boat.kind === "sail") sail += 1;
      else ferry += 1;
      const fx = Math.sin(pose.rot);
      const fz = Math.cos(pose.rot);
      if (!low && pose.speed > 0.6 && wakes < 24) {
        this.putEuler(this.wakes, wakes, pose.x, BOAT_SEA_Y + 0.04, pose.z, scale, 1, scale * Math.min(1.2, pose.speed / 4), 0, pose.rot, 0, 0xffffff);
        wakes += 1;
        if (spawnWake) {
          const sternDist = boat.kind === "cargo" ? 4.2 : boat.kind === "ferry" ? 2.6 : 1.5;
          if (this.harborWakePuffs.length >= 96) this.harborWakePuffs.shift();
          this.harborWakePuffs.push({
            x: pose.x - fx * sternDist,
            z: pose.z - fz * sternDist,
            vx: -fx * 0.45,
            vz: -fz * 0.45,
            yaw: pose.rot,
            age: 0,
            maxAge: 2.2,
            scale0: boat.kind === "cargo" ? 1.25 : boat.kind === "ferry" ? 0.9 : 0.58,
          });
        }
      }
      // Port (red), Starboard (green) & Masthead (warm white) navigation lights at night
      if (navGlow > 0.03 && navLights + 3 <= 96) {
        const at = BOAT_LAMPS[boat.kind];
        const lamp = (side: number, along: number, up: number, size: number, color: number): void =>
          this.put(this.boatNavLights, navLights++, pose.x + fz * side * scale + fx * along * scale, y + up * scale, pose.z - fx * side * scale + fz * along * scale, size, size, size, 0, color);
        lamp(-at.side[0], at.side[1], at.side[2], at.orb, 0xff3b30);
        lamp(at.side[0], at.side[1], at.side[2], at.orb, 0x36e86b);
        lamp(0, at.mast[0], at.mast[1], at.orb * 1.1, 0xfff1cc);
      }
    }

    // Update pooled trailing wake rings for harbor traffic boats
    let ringCount = 0;
    if (!low) {
      for (let i = this.harborWakePuffs.length - 1; i >= 0; i -= 1) {
        const p = this.harborWakePuffs[i]!;
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.harborWakePuffs.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        const life = p.age / p.maxAge;
        const radX = p.scale0 * (0.8 + life * 2.4);
        const radZ = p.scale0 * (1.1 + life * 1.8);
        const fade = (1 - life) * (1 - life) * 0.78;
        const shade = (Math.round(fade * 240) << 16) | (Math.round(fade * 248) << 8) | Math.round(fade * 255);
        this.putEuler(this.harborWakeRings, ringCount, p.x, BOAT_SEA_Y + 0.03, p.z, radX, 1, radZ, 0, p.yaw, 0, shade);
        ringCount += 1;
      }
    } else {
      this.harborWakePuffs.length = 0;
    }

    (this.boatNavLights.material as THREE.MeshBasicMaterial).opacity = 0.88 * navGlow;
    this.finish(this.cargoBoats, cargo);
    this.finish(this.fishBoats, fish);
    this.finish(this.ferryBoats, ferry);
    this.finish(this.sailBoats, sail);
    this.finish(this.wakes, low ? 0 : wakes);
    this.finish(this.harborWakeRings, ringCount);
    this.finish(this.boatNavLights, navLights);
  }


  /** 0.181: pick a few open-sea spots near the map edge, well away from land, for distant sailboats. */
  private sailsKey = "";
  private sailsLanes: unknown = null;

  private syncOffshoreSails(city: CityState): void {
    const key = `${this.islandStamp}:${this.quality.level}`;
    if (key === this.sailsKey && this.sailsLanes === this.seaLanes) return;
    this.sailsKey = key;
    this.sailsLanes = this.seaLanes;
    this.offshore = [];
    if (this.quality.level === "low") {
      this.finish(this.offshoreSails, 0);
      return;
    }
    const want = this.quality.level === "medium" ? 2 : 3;
    const w = city.width;
    const h = city.height;
    const clear = (x: number, y: number, r: number): boolean => {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (!inBounds(city, x + dx, y + dy) || !isWater(city, cellIndex(city, x + dx, y + dy))) return false;
        }
      }
      return true;
    };
    const cands: { x: number; z: number }[] = [];
    for (let y = 1; y < h - 1; y += 2) {
      for (let x = 1; x < w - 1; x += 2) {
        const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
        if (edge > 7) continue;
        if (!clear(x, y, 3)) continue;
        const world = cellToWorld(city, x, y);
        if (!laneClear(this.seaLanes, world.x, world.z, CELL_SIZE * 2)) continue;
        cands.push({ x: world.x, z: world.z });
      }
    }
    const stride = Math.max(1, Math.floor(cands.length / 11));
    for (let k = 0; k < cands.length && this.offshore.length < want; k += 1) {
      const c = cands[(k * stride + 3) % cands.length]!;
      if (this.offshore.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < CELL_SIZE * 9)) continue;
      this.offshore.push({ x: c.x, z: c.z, phase: this.offshore.length * 2.3 });
    }
    if (this.offshore.length === 0) this.finish(this.offshoreSails, 0);
  }

  private paintOffshoreSails(): void {
    let n = 0;
    for (const s of this.offshore) {
      const t = this.flightTime * 0.05 + s.phase;
      const x = s.x + Math.sin(t) * CELL_SIZE * 1.1;
      const z = s.z + Math.sin(t * 0.7 + 1.3) * CELL_SIZE * 0.9;
      const vx = Math.cos(t) * 1.1;
      const vz = Math.cos(t * 0.7 + 1.3) * 0.63;
      const bob = Math.sin(this.flightTime * 1.1 + s.phase) * 0.07;
      const heel = 0.07 + Math.sin(this.flightTime * 0.6 + s.phase) * 0.03;
      this.putEuler(this.offshoreSails, n++, x, BOAT_SEA_Y + bob, z, 0.9, 0.9, 0.9, 0.02, Math.atan2(vx, vz), heel, 0xffffff);
    }
    this.finish(this.offshoreSails, n);
  }

  /** Landmark ferris wheels turn slowly (one turn ≈ 40 s). */
  private paintWheels(): void {
    if (!this.shown || this.wheelCells.length === 0) {
      this.finish(this.wheelRims, 0);
      return;
    }
    let count = 0;
    for (const index of this.wheelCells) {
      if (count >= 4) break;
      const { x, y } = cellCoords(this.shown, index);
      const world = cellToWorld(this.shown, x, y);
      const grow = this.birthScale(index);
      this.putEuler(this.wheelRims, count, world.x, this.heightOf(index) + 7.4 * grow, world.z, grow, grow, grow, 0, 0, this.flightTime * 0.16, 0xffffff);
      count += 1;
    }
    this.finish(this.wheelRims, count);
  }

  private paintCranes(): void {
    // Replaced in 0.148 by grounded Studio slewing harbor cranes in BuildingAnimLayer.
    this.finish(this.cranes, 0);
  }

  /** Soft surf / whitewater along the beach, pulsing toward the sea. */
  private paintPlanes(): void {
    if (!this.shown) {
      this.finish(this.planes, 0);
      this.finish(this.planesGrounded, 0);
      this.finish(this.planeNavLights, 0);
      return;
    }
    let air = 0;
    let ground = 0;
    let nav = 0;
    for (const flight of this.flights) {
      const t = this.flightTime + flight.phase;
      const bigAir = isBigAirport(this.shown, flight.cell);
      const scale = flight.parked ? (bigAir ? 1.32 : 0.72) : (bigAir ? 1.65 : 1.05);
      const pose = planePose(this.shown, flight.cell, t, flight.parked);
      flight.x = pose.x;
      flight.y = pose.y;
      flight.z = pose.z;
      flight.rotY = pose.rotY;
      if (pose.grounded && ground < 24) {
        this.putEuler(this.planesGrounded, ground++, pose.x, pose.y, pose.z, scale, scale, scale, pose.roll, pose.rotY, pose.pitch, 0xffffff);
      } else if (air < 24) {
        this.putEuler(this.planes, air++, pose.x, pose.y, pose.z, scale, scale, scale, pose.roll, pose.rotY, pose.pitch, 0xffffff);
      }
      // Aviation lights: steady port-red & starboard-green wingtip lights + double-flash white strobe + pulsing red beacon
      if (nav + 5 <= 128) {
        const cs = Math.cos(pose.rotY);
        const sn = Math.sin(pose.rotY);
        // Plane local +x is nose, +z is starboard, -z is port
        const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
          pose.x + (lx * cs + lz * sn) * scale,
          pose.y + ly * scale,
          pose.z + (-lx * sn + lz * cs) * scale,
        ];
        const strobeCycle = (t * 0.85) % 1;
        const strobeOn = strobeCycle < 0.08 || (strobeCycle > 0.14 && strobeCycle < 0.22);
        const beaconOn = ((t * 0.95 + 0.35) % 1) < 0.18;
        const navSize = this.lastNightAmt > 0.2 ? 1.55 : 1.05;
        // Port wingtip red (-z)
        const [px, py, pz] = toW(-0.34, 0.56, -3.28);
        this.put(this.planeNavLights, nav++, px, py, pz, navSize, navSize, navSize, 0, 0xff2e24);
        // Starboard wingtip green (+z)
        const [sx, sy, sz] = toW(-0.34, 0.56, 3.28);
        this.put(this.planeNavLights, nav++, sx, sy, sz, navSize, navSize, navSize, 0, 0x28eb62);
        // Blinking white wingtip strobes
        if (strobeOn) {
          const st = navSize * 1.45;
          this.put(this.planeNavLights, nav++, px, py + 0.22, pz, st, st, st, 0, 0xffffff);
          this.put(this.planeNavLights, nav++, sx, sy + 0.22, sz, st, st, st, 0, 0xffffff);
        }
        // Pulsing red top fuselage anti-collision beacon
        if (beaconOn) {
          const [bx, by, bz] = toW(-0.2, 0.96, 0);
          const bs = navSize * 1.3;
          this.put(this.planeNavLights, nav++, bx, by, bz, bs, bs, bs, 0, 0xff3020);
        }
      }
    }
    this.finish(this.planes, air);
    this.finish(this.planesGrounded, ground);
    this.finish(this.planeNavLights, nav);
  }

  /** World centre of a grid cell. Cached and shared (read-only): called ~10× per car/pedestrian per frame. */
  private point(index: number): { x: number; z: number } {
    const cached = CELL_POINTS[index];
    if (cached) return cached;
    const x = index % GRID_SIZE;
    const y = Math.floor(index / GRID_SIZE);
    const made = cellToWorld({ width: GRID_SIZE, height: GRID_SIZE }, x, y);
    CELL_POINTS[index] = made;
    return made;
  }

  /** The coloured squares of the map views. Apart from the buildings, so a view that is switched on (zones are by default) costs no repaint of the island. */
  private paintOverlays(city: CityState, overlays: Overlays): void {
    this.zones.reset();
    this.power.reset();
    this.water.reset();
    this.dataOverlay.reset();
    const serviceSpots: { x: number; y: number; radius: number }[] = [];
    if (overlays.services) {
      for (let si = 0; si < city.services.length; si += 1) {
        const sk = city.services[si];
        if (sk === ServiceKind.None) continue;
        const sinfo = serviceInfo(sk);
        if (!sinfo || sinfo.radius <= 0) continue;
        const sc = cellCoords(city, si);
        const effRadius = Math.max(2, Math.round(sinfo.radius * (cellBudget(city, si) / 100)));
        serviceSpots.push({ x: sc.x, y: sc.y, radius: effRadius });
      }
    }
    const data = overlays.mood || overlays.services || overlays.logistics;
    const count = overlays.zones || overlays.power || overlays.water || data ? city.width * city.height : 0;
    for (let index = 0; index < count; index += 1) {
      if (!data && city.zones[index] === Zone.None && city.levels[index] === 0 && city.services[index] === ServiceKind.None && !isLine(city, index) && !isPipe(city, index)) continue;
      const x = index % city.width;
      const y = (index / city.width) | 0;
      if (isLine(city, index) || isPipe(city, index)) {
        if (overlays.power) {
          this.power.addCell(city, index, 0.94, 0.11, (city.utility[index] & POWER_BIT) !== 0 ? 0xffd45a : 0x6a6358);
        }
        if (overlays.water) {
          this.water.addCell(city, index, 0.90, 0.09, (city.utility[index] & WATER_BIT) !== 0 ? 0x4ea6e6 : 0x6a7c86);
        }
      }
      if (overlays.power && (city.levels[index] > 0 || isPlant(city.services[index]) || isCivicSupply(city.services[index]) || ((city.utility[index] & POWER_BIT) !== 0 && city.zones[index] !== Zone.None && !isRoad(city, index)))) {
        const live = (city.utility[index] & POWER_BIT) !== 0;
        this.power.addCell(city, index, 0.86, 0.10, live ? 0xffe08a : 0x8a3d36);
      }
      if (overlays.water && (city.levels[index] > 0 || city.services[index] === ServiceKind.Water || isCivicSupply(city.services[index]) || ((city.utility[index] & WATER_BIT) !== 0 && city.zones[index] !== Zone.None && !isRoad(city, index)))) {
        const live = (city.utility[index] & WATER_BIT) !== 0;
        this.water.addCell(city, index, 0.80, 0.08, live ? 0x6cbcf0 : 0x4a5a66);
      }

      if (overlays.zones && city.zones[index] !== Zone.None && !isRoad(city, index)) {
        const color =
          city.zones[index] === Zone.Residential ? 0x3f9d55
          : city.zones[index] === Zone.Commercial ? 0x2f86c6
          :           city.zones[index] === Zone.Farm
            ? ((city.skills[index] & 0b1000) !== 0 ? 0x7a9a55 : 0xc4b44a)
          : city.zones[index] === Zone.Mine
            ? 0x7a6a5a
          : city.zones[index] === Zone.Lumber
            ? 0x6f8a4c
          : 0xd0892b;
        this.zones.addCell(city, index, 0.92, 0.06, color);
      }

      if (overlays.mood && !isWater(city, index)) {
        let moodColor: number | null = null;
        if (city.zones[index] === Zone.Residential && city.levels[index] > 0) {
          const hasP = (city.utility[index] & POWER_BIT) !== 0;
          const hasW = (city.utility[index] & WATER_BIT) !== 0;
          let score = 0.45 + (hasP ? 0.16 : -0.22) + (hasW ? 0.16 : -0.22);
          if (serviceNearby(city, index, ServiceKind.Park)) score += 0.12;
          if (serviceNearby(city, index, ServiceKind.Clinic)) score += 0.1;
          if (serviceNearby(city, index, ServiceKind.School)) score += 0.07;
          score += moodBonus(city, index);
          moodColor = score >= 0.74 ? 0x45bc68 : score >= 0.48 ? 0xebb944 : 0xdc4f3d;
        } else if (city.services[index] === ServiceKind.Park || city.services[index] === ServiceKind.Wheel || city.services[index] === ServiceKind.CityHall || city.services[index] === ServiceKind.Tower || isBigTierpark(city, index)) {
          moodColor = 0x389c78;
        }
        if (moodColor !== null) {
          this.dataOverlay.addCell(city, index, 0.88, 0.09, moodColor);
        }
      } else if (overlays.services && !isWater(city, index)) {
        let svcColor: number | null = null;
        const sk = city.services[index];
        const sinfo = sk !== ServiceKind.None ? serviceInfo(sk) : null;
        if (sinfo && sinfo.radius > 0) {
          svcColor = 0xf2c249;
        } else if (!isRoad(city, index)) {
          let hits = 0;
          for (const sp of serviceSpots) {
            if (Math.max(Math.abs(sp.x - x), Math.abs(sp.y - y)) <= sp.radius) hits += 1;
          }
          if (hits >= 3) svcColor = 0x2ea866;
          else if (hits === 2) svcColor = 0x52c484;
          else if (hits === 1) svcColor = 0x4db5c8;
          else if (city.levels[index] > 0) svcColor = 0xc95a4c;
        }
        if (svcColor !== null) {
          this.dataOverlay.addCell(city, index, 0.88, 0.09, svcColor);
        }
      } else if (overlays.logistics && !isWater(city, index)) {
        let logiColor: number | null = null;
        const sk = city.services[index];
        const zn = city.zones[index];
        if (sk === ServiceKind.Logistics) {
          logiColor = 0xf2be46;
        } else if (isSupplyBoosted(city, index)) {
          logiColor = 0x38c46e;
        } else if (zn === Zone.Farm || zn === Zone.Mine || zn === Zone.Lumber || sk === ServiceKind.Harbor || sk === ServiceKind.Airport) {
          logiColor = 0x48a8db;
        } else if ((zn === Zone.Commercial || zn === Zone.Industrial) && city.levels[index] > 0) {
          logiColor = 0x62737c;
        }
        if (logiColor !== null) {
          this.dataOverlay.addCell(city, index, 0.88, 0.09, logiColor);
        }
      }
    }
    this.zones.commit();
    this.power.commit();
    this.water.commit();
    this.dataOverlay.commit();
  }

  /** For tests: everything standing on the map, place by place. `fresh` paints the whole island anew first. */
  census(city: CityState, overlays: Overlays, fresh: boolean): string[] {
    if (fresh) {
      this.staticPaintMode = "";
      this.staticStamp = "";
      this.sync(city, overlays);
    }
    const out: string[] = [];
    const meshes = new Set(this.staticCellOps.flatMap((ops) => ops.map((op) => this.meshOfStaticOp(op))));
    for (const mesh of [...this.treeMeshes.values(), ...this.rockMeshes.values(), this.tufts, this.wildBushes, this.wildFlowers, this.wildFerns]) meshes.add(mesh);
    for (const mesh of meshes) {
      if (!mesh?.visible) continue;
      const m = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count; i += 1) if (m[i * 16 + 5] !== 0) out.push(`${mesh.id}:${m[i * 16 + 12]!.toFixed(2)}:${m[i * 16 + 13]!.toFixed(2)}:${m[i * 16 + 14]!.toFixed(2)}:${m[i * 16]!.toFixed(2)}`);
    }
    return out.sort();
  }

  private placeAllBadges(city: CityState, overlays: Overlays): void {
    const badges = this.decorations ? helpBadges(city) : { homes: [], workplaces: [] };
    this.placeBadges(this.idleBadges, this.idleMaterial, overlays.power || overlays.water ? [] : badges.homes, city, 4.8);
    this.placeBadges(this.jobBadges, this.jobMaterial, overlays.power || overlays.water ? [] : badges.workplaces, city, 4.6);
    const mixedOut = this.decorations && !overlays.power && !overlays.water;
    this.placeBadges(this.utilityBadges, this.utilityMaterial, mixedOut ? utilityOutageBadges(city) : [], city, 5.4);
    this.placeBadges(this.powerOutBadges, this.powerOutMaterial, overlays.power ? powerOutageBadges(city) : [], city, 8.2);
    this.placeBadges(this.waterOutBadges, this.waterOutMaterial, overlays.water ? waterOutageBadges(city) : [], city, 8.2);
  }

  private placeBadges(pool: THREE.Sprite[], material: THREE.SpriteMaterial, cells: number[], city: CityState, scale = 4.8): void {
    while (pool.length < cells.length) {
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(scale, scale, 1);
      sprite.visible = false;
      sprite.renderOrder = 8;
      this.scene.add(sprite);
      pool.push(sprite);
    }
    cells.forEach((cell, slot) => {
      const coords = cellCoords(city, cell);
      const spot = cellToWorld(city, coords.x, coords.y);
      const shape =
        (city.zones[cell] === Zone.Farm
          ? modelForFarm(city.skills[cell])
          : city.zones[cell] === Zone.Mine
            ? modelForMine(city.skills[cell])
          : city.zones[cell] === Zone.Lumber
            ? modelForLumber(city.skills[cell])
          : modelForBuilding(city, cell))
        ?? cityServiceModel(city.services[cell]);
      const top = this.heightOf(cell) + (shape?.height ?? 4) + 3.2;
      const sprite = pool[slot];
      sprite.visible = true;
      sprite.userData.baseY = top;
      sprite.userData.scale = scale;
      sprite.scale.set(scale, scale, 1);
      sprite.position.set(spot.x, top, spot.z);
    });
    for (let index = cells.length; index < pool.length; index += 1) pool[index].visible = false;
  }

  private driveHeight(index: number): number {
    const city = this.shown;
    if (!city) return this.heightOf(index) + ROAD_SURFACE;
    // Kenney road/bridge tiles follow the shared corner surface
    if (this.roadTilesReady && isRoad(city, index)) {
      const { x, y } = cellCoords(city, index);
      const surface = roadSurfaceAt(roadCellCorners(city, x, y), 0, 0);
      return surface;
    }
    const base = this.heightOf(index);
    if (!isBridge(city, index)) return base + ROAD_SURFACE;
    return bridgeCrest(city, index) + BRIDGE_DECK_TOP;
  }

  private readonly roadCorners = new Map<number, [number, number, number, number]>();
  private cornersOf = { city: null as CityState | null, revision: -1, terrain: -1 };

  /** Asphalt under a spot, null beside the road. Asked for every car and walker: corners are kept until something is built. */
  private roadTop(x: number, z: number, pavement: boolean): number | null {
    const city = this.shown;
    if (!city || !this.roadTilesReady) return null;
    const terrain = city.terrainDeltas?.rev ?? 0;
    const seen = this.cornersOf;
    if (seen.city !== city || seen.revision !== city.revision || seen.terrain !== terrain) {
      this.roadCorners.clear();
      this.cornersOf = { city, revision: city.revision, terrain };
    }
    const cx = Math.floor(x / CELL_SIZE + city.width / 2);
    const cy = Math.floor(z / CELL_SIZE + city.height / 2);
    if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) return null;
    const index = cy * city.width + cx;
    if (!isRoad(city, index)) return null;
    let corners = this.roadCorners.get(index);
    if (!corners) this.roadCorners.set(index, (corners = roadCellCorners(city, cx, cy)));
    const dx = x - (cx + 0.5 - city.width / 2) * CELL_SIZE;
    const dz = z - (cy + 0.5 - city.height / 2) * CELL_SIZE;
    return roadSurfaceAt(corners, dx, dz) + (pavement ? pavementAt(city, cx, cy, dx, dz) : 0) + streetTop(city, x, z);
  }

  private heightOf(index: number): number {
    if (!this.shown) return 0;
    const { x, y } = cellCoords(this.shown, index);
    const w = cellToWorld(this.shown, x, y);
    return sampleLiveTerrainHeight(this.shown, w.x, w.z);
  }

  private faceSmileys(camera: THREE.Camera): void {
    this.faceCamera(this.smileys, camera);
    this.faceCamera(this.talkBubbles, camera);
  }

  private faceCamera(signs: THREE.InstancedMesh, camera: THREE.Camera): void {
    if (signs.count === 0) return;
    for (let slot = 0; slot < signs.count; slot += 1) {
      signs.getMatrixAt(slot, this.smileyDummy.matrix);
      this.smileyDummy.matrix.decompose(this.smileyDummy.position, this.smileyDummy.quaternion, this.smileyDummy.scale);
      this.smileyDummy.lookAt(camera.position);
      this.smileyDummy.updateMatrix();
      signs.setMatrixAt(slot, this.smileyDummy.matrix);
    }
    uploadUsed(signs.instanceMatrix, signs.count);
  }

  /**
   * Place one Kenney road tile (geometry is one cell wide, bottom at y = 0).
   * `deform` holds corner offsets (local NW, NE, SE, SW) relative to `bottomY` plus the diagonal flag.
   */
  private putRoadTile(
    choice: { kind: RoadTileKind; quarterTurns: number },
    x: number,
    bottomY: number,
    z: number,
    deform: { corners: readonly [number, number, number, number]; flippedDiagonal: boolean } | null,
  ): void {
    if (this.paintCell >= 0 && !this.replayingStatic) {
      this.staticCellOps[this.paintCell]!.push({
        t: "road",
        choice: { kind: choice.kind, quarterTurns: choice.quarterTurns },
        x,
        bottomY,
        z,
        deform: deform ? { corners: [deform.corners[0], deform.corners[1], deform.corners[2], deform.corners[3]], flippedDiagonal: deform.flippedDiagonal } : null,
      });
    }
    this.innerStaticPut = true;
    try {
      const mesh = this.roadTiles.get(choice.kind);
      if (!mesh) return;
      const slot = this.roadTileSlots.get(choice.kind) ?? 0;
      if (!this.staticPartial && slot >= mesh.instanceMatrix.count) return;
      this.put(mesh, slot, x, bottomY, z, 1, 1, 1, choice.quarterTurns * (Math.PI / 2), 0xffffff);
      const live = this.lastPutSlot;
      const roadOp = this.paintCell >= 0 && !this.replayingStatic ? this.staticCellOps[this.paintCell]!.at(-1) : undefined;
      if (roadOp && roadOp.t === "road") roadOp.slot = live;
      const attr = this.roadTileRamps.get(choice.kind);
      if (attr) {
        const array = attr.array as Float32Array;
        if (deform) array.set(deform.corners, live * 4);
        else array.fill(0, live * 4, live * 4 + 4);
      }
      const diag = this.roadTileDiags.get(choice.kind);
      if (diag) (diag.array as Float32Array)[live] = deform?.flippedDiagonal ? 1 : 0;
      if (!this.staticPartial) this.roadTileSlots.set(choice.kind, slot + 1);
    } finally {
      this.innerStaticPut = false;
    }
  }

  /**
   * Bridge cell with Kenney pieces: deck tile chosen by the connection mask, Kenney bridge
   * supports on straight spans, separate pillars otherwise. Ramps slope the deck from the
   * cell centre (crest) to each connected edge (midpoint to the neighbour, land road level).
   */
  private layKenneyBridge(
    city: CityState,
    cellX: number,
    cellY: number,
    x: number,
    z: number,
    curbs: number,
    poles: number,
    cables: number,
  ): { curbs: number; poles: number; cables: number } {
    const index = cellY * city.width + cellX;
    const mask = city.roads[index] & 0b1111;
    const center = bridgeCrest(city, index) + BRIDGE_DECK_TOP;
    // Shared grid-corner deck heights: shore corners drop to the land road level, span corners stay high.
    const corners = roadCellCorners(city, cellX, cellY);
    const sloped = corners.some((h) => Math.abs(h - center) > 0.02);
    const choice = chooseRoadTile(mask, !sloped);
    const useBridgePiece = choice.kind === "bridge" && externalRoadTile("bridge") !== null;
    if (choice.kind === "bridge" && !useBridgePiece) choice.kind = "straight";
    const surfaceOffset = useBridgePiece ? KENNEY_BRIDGE_DECK_SURFACE : KENNEY_ROAD_SURFACE;
    const deform = roadTileDeform(corners, choice.quarterTurns, center);
    this.putRoadTile(choice, x, center - surfaceOffset, z, deform);
    // 0.169: Always place solid bridge piers under every bridge span so bridges visibly rest on piers in the water.
    this.layBridgePillars(mask, x, z, corners);
    return this.layBridgeDetails(city, cellX, cellY, x, z, mask, corners, curbs, poles, cables);
  }

  /** 0.155: Stone parapet curbs, dark-steel safety railings, water pier caissons & warm lantern posts on bridges. */
  private layBridgeDetails(
    city: CityState,
    cellX: number,
    cellY: number,
    x: number,
    z: number,
    mask: number,
    corners: readonly [number, number, number, number],
    curbs: number,
    poles: number,
    cables: number,
  ): { curbs: number; poles: number; cables: number } {
    const openSides: Array<{ bit: number; dx: number; dz: number; alongX: boolean }> = [
      { bit: 1, dx: 0, dz: -1, alongX: true },
      { bit: 2, dx: 1, dz: 0, alongX: false },
      { bit: 4, dx: 0, dz: 1, alongX: true },
      { bit: 8, dx: -1, dz: 0, alongX: false },
    ];
    const edge = CELL_SIZE * 0.46;
    const railSpan = CELL_SIZE * 1.01;
    const stone = 0xb9b0a0;
    const iron = 0x353c45;
    const hasLamp = ((cellX + cellY) & 1) === 0;
    for (const side of openSides) {
      if ((mask & side.bit) !== 0) continue;
      const lx = side.dx * edge;
      const lz = side.dz * edge;
      // 0.170: Match bridge parapet curb & steel handrails to the exact ramp slope so sloped approaches never stick out horizontally.
      const halfSpan = CELL_SIZE * 0.5;
      const y0 = side.alongX ? roadSurfaceAt(corners, -halfSpan, lz) : roadSurfaceAt(corners, lx, -halfSpan);
      const ym = side.alongX ? roadSurfaceAt(corners, 0, lz) : roadSurfaceAt(corners, lx, 0);
      const y1 = side.alongX ? roadSurfaceAt(corners, halfSpan, lz) : roadSurfaceAt(corners, lx, halfSpan);
      const sy = ym;
      // 0.175: If a curved/ramp edge bends at the midpoint along the cell diagonal, split into 2 flush half-segments so railings never poke above or below the road surface.
      const splitMid = Math.abs(ym - (y0 + y1) * 0.5) > 0.04;
      const segs = splitMid
        ? [
            { a: -halfSpan, b: 0, ya: y0, yb: ym },
            { a: 0, b: halfSpan, ya: ym, yb: y1 },
          ]
        : [{ a: -halfSpan, b: halfSpan, ya: y0, yb: y1 }];
      for (const seg of segs) {
        const segRun = seg.b - seg.a;
        const segSpan = segRun * (railSpan / CELL_SIZE);
        const segMid = (seg.a + seg.b) * 0.5;
        const segY = (seg.ya + seg.yb) * 0.5;
        const segDy = seg.yb - seg.ya;
        const slopeLen = Math.hypot(segSpan, segDy * (segSpan / segRun));
        const rx = side.alongX ? 0 : -Math.atan2(segDy, segRun);
        const rz = side.alongX ? Math.atan2(segDy, segRun) : 0;
        const cx = x + (side.alongX ? segMid : lx);
        const cz = z + (side.alongX ? lz : segMid);
        // Continuous stone parapet curb along the open edge
        if ((growInstances(this.curbs, curbs), curbs < this.curbs.instanceMatrix.count)) {
          this.putEuler(this.curbs, curbs, cx, segY + 0.18, cz, side.alongX ? slopeLen : 0.36, 0.38, side.alongX ? 0.36 : slopeLen, rx, 0, rz, stone);
          curbs += 1;
        }
        // Continuous top steel handrail bar + mid-height safety rail for unmistakable bridge balustrade
        if ((growInstances(this.cables, cables), cables < this.cables.instanceMatrix.count)) {
          this.putEuler(this.cables, cables, cx, segY + 0.94, cz, side.alongX ? slopeLen : 0.15, 0.12, side.alongX ? 0.15 : slopeLen, rx, 0, rz, iron);
          cables += 1;
        }
        if ((growInstances(this.cables, cables), cables < this.cables.instanceMatrix.count)) {
          this.putEuler(this.cables, cables, cx, segY + 0.58, cz, side.alongX ? slopeLen : 0.1, 0.08, side.alongX ? 0.1 : slopeLen, rx, 0, rz, 0x4b5560);
          cables += 1;
        }
      }
      // Five slender vertical railing balusters along the span
      for (const offset of [-4.2, -2.1, 0, 2.1, 4.2]) {
        if ((growInstances(this.poles, poles), poles >= this.poles.instanceMatrix.count)) break;
        const px = side.alongX ? offset : lx;
        const pz = side.alongX ? lz : offset;
        const py = roadSurfaceAt(corners, px, pz);
        this.put(this.poles, poles, x + px, py + 0.56, z + pz, 0.15, 0.78, 0.15, 0, iron);
        poles += 1;
      }
      // Warm bridge lantern post with dark-iron cap on every 2nd bridge cell
      if (hasLamp && (growInstances(this.poles, poles), poles < this.poles.instanceMatrix.count)) {
        this.put(this.poles, poles, x + lx, sy + 1.55, z + lz, 0.18, 2.75, 0.18, 0, iron);
        poles += 1;
        if ((growInstances(this.curbs, curbs), curbs < this.curbs.instanceMatrix.count)) {
          this.put(this.curbs, curbs, x + lx, sy + 3.24, z + lz, 0.44, 0.12, 0.44, 0, iron);
          curbs += 1;
        }
      }
    }
    // 0.182: Steel edge girders under the deck along both open sides, following the deck slope.
    for (const side of openSides) {
      if ((mask & side.bit) !== 0 || (growInstances(this.cables, cables), cables >= this.cables.instanceMatrix.count)) continue;
      const gx = side.dx * CELL_SIZE * 0.37;
      const gz = side.dz * CELL_SIZE * 0.37;
      const halfSpan = CELL_SIZE * 0.5;
      const g0 = side.alongX ? roadSurfaceAt(corners, -halfSpan, gz) : roadSurfaceAt(corners, gx, -halfSpan);
      const g1 = side.alongX ? roadSurfaceAt(corners, halfSpan, gz) : roadSurfaceAt(corners, gx, halfSpan);
      const gm = (g0 + g1) * 0.5;
      const gDy = g1 - g0;
      const gLen = Math.hypot(CELL_SIZE, gDy);
      const grx = side.alongX ? 0 : -Math.atan2(gDy, CELL_SIZE);
      const grz = side.alongX ? Math.atan2(gDy, CELL_SIZE) : 0;
      this.putEuler(this.cables, cables, x + gx, gm - 0.42, z + gz, side.alongX ? gLen : 0.22, 0.46, side.alongX ? 0.22 : gLen, grx, 0, grz, 0x3d4a55);
      cables += 1;
    }
    // 0.182: Stone bridge heads (Widerlager) where a bridge arm meets a land road — solid bank walls under the deck end.
    const shoreArms = [
      { bit: 1, dx: 0, dz: -1 },
      { bit: 2, dx: 1, dz: 0 },
      { bit: 4, dx: 0, dz: 1 },
      { bit: 8, dx: -1, dz: 0 },
    ];
    for (const arm of shoreArms) {
      if ((mask & arm.bit) === 0) continue;
      const nx = cellX + arm.dx;
      const ny = cellY + arm.dz;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const ni = ny * city.width + nx;
      if (!isRoad(city, ni) || isBridge(city, ni)) continue;
      const ex = arm.dx * CELL_SIZE * 0.47;
      const ez = arm.dz * CELL_SIZE * 0.47;
      const deckY = roadSurfaceAt(corners, ex, ez);
      const alongX = arm.dz === 0;
      // Cross wall under the deck end, from below the water line up to the deck underside.
      const bottom = Math.min(BOAT_SEA_Y - 0.9, deckY - 1.2);
      const top = deckY - 0.22;
      if ((growInstances(this.curbs, curbs), curbs < this.curbs.instanceMatrix.count)) {
        this.put(this.curbs, curbs, x + ex, (bottom + top) * 0.5, z + ez, alongX ? 0.9 : 7.6, top - bottom, alongX ? 7.6 : 0.9, 0, 0x9a9286);
        curbs += 1;
      }
      // Two wing walls flanking the approach, outside the parapets.
      for (const sign of [-1, 1]) {
        if ((growInstances(this.curbs, curbs), curbs >= this.curbs.instanceMatrix.count)) break;
        const wx = x + ex + (alongX ? -arm.dx * 0.5 : sign * 4.25);
        const wz = z + ez + (alongX ? sign * 4.25 : -arm.dz * 0.5);
        this.put(this.curbs, curbs, wx, deckY - 0.55, wz, alongX ? 1.9 : 0.55, 1.5, alongX ? 0.55 : 1.9, 0, 0xa9a193);
        curbs += 1;
        // Coping stone on top of each wing wall
        if ((growInstances(this.curbs, curbs), curbs < this.curbs.instanceMatrix.count)) {
          this.put(this.curbs, curbs, wx, deckY + 0.26, wz, alongX ? 2.0 : 0.68, 0.14, alongX ? 0.68 : 2.0, 0, 0xc9c0ae);
          curbs += 1;
        }
      }
    }
    // Solid stone caisson footings aligned directly under the bridge pillars
    const connected = openSides.filter((s) => (mask & s.bit) !== 0);
    const arms = connected.length > 0 ? connected : [openSides[1]!, openSides[3]!];
    const along = CELL_SIZE * 0.3;
    const lateral = CELL_SIZE * 0.43;
    const seen: Array<[number, number]> = [];
    for (const arm of arms) {
      for (const sign of [-1, 1]) {
        if ((growInstances(this.curbs, curbs), curbs >= this.curbs.instanceMatrix.count)) break;
        const px = x + arm.dx * along + -arm.dz * lateral * sign;
        const pz = z + arm.dz * along + arm.dx * lateral * sign;
        if (seen.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 0.5)) continue;
        seen.push([px, pz]);
        this.put(this.curbs, curbs, px, -0.58, pz, 1.38, 1.3, 1.38, 0, 0x8e877c);
        curbs += 1;
      }
    }
    return { curbs, poles, cables };
  }

  /** Kenney bridge pillars under the deck, on both sides of every connected arm. */
  private layBridgePillars(
    mask: number,
    x: number,
    z: number,
    corners: readonly [number, number, number, number],
  ): void {
    const pillar = this.roadTiles.get("pillar");
    if (!pillar) return;
    const sides = [
      { bit: 1, dx: 0, dz: -1 },
      { bit: 2, dx: 1, dz: 0 },
      { bit: 4, dx: 0, dz: 1 },
      { bit: 8, dx: -1, dz: 0 },
    ];
    const connected = sides.filter((side) => (mask & side.bit) !== 0);
    const arms = connected.length > 0 ? connected : [sides[1]!, sides[3]!];
    // Deck underside ≈ asphalt surface − 0.1 (tile thickness 0.2, asphalt at 0.1).
    const underside = KENNEY_ROAD_SURFACE;
    const along = CELL_SIZE * 0.3;
    const lateral = CELL_SIZE * 0.43;
    const seen: Array<[number, number]> = [];
    for (const arm of arms) {
      for (const sign of [-1, 1]) {
        const px = x + arm.dx * along + -arm.dz * lateral * sign;
        const pz = z + arm.dz * along + arm.dx * lateral * sign;
        if (seen.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 0.5)) continue;
        seen.push([px, pz]);
        const slot = this.roadTileSlots.get("pillar") ?? 0;
        if (slot >= pillar.instanceMatrix.count) return;
        const deckBottom = roadSurfaceAt(corners, px - x, pz - z) - underside - 0.02;
        const height = Math.max(0.3, deckBottom - PILLAR_BOTTOM);
        this.dummy.position.set(px, PILLAR_BOTTOM, pz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1.6, height / KENNEY_PILLAR_HEIGHT, 1.6);
        this.dummy.updateMatrix();
        pillar.setMatrixAt(slot, this.dummy.matrix);
        this.tint.set(0xffffff);
        pillar.setColorAt(slot, this.tint);
        this.roadTileSlots.set("pillar", slot + 1);
      }
    }
  }

  private layBridge(
    city: CityState,
    cellX: number,
    cellY: number,
    x: number,
    z: number,
    curbs: number,
    roads: number,
    poles: number,
    cables: number,
  ): { curbs: number; roads: number; poles: number; cables: number } {
    const index = cellY * city.width + cellX;
    const mask = city.roads[index] & 0b1111;
    const crest = bridgeCrest(city, index);
    const arms = [
      { bit: 1, ox: 0, oz: -1, alongX: false },
      { bit: 2, ox: 1, oz: 0, alongX: true },
      { bit: 4, ox: 0, oz: 1, alongX: false },
      { bit: 8, ox: -1, oz: 0, alongX: true },
    ];
    const active = arms.filter((arm) => (mask & arm.bit) !== 0);
    const used = active.length > 0 ? active : arms.filter((arm) => arm.alongX);
    const deck = CELL_SIZE * 0.78;
    this.put(this.asphalt, roads, x, crest, z, deck, 0.16, deck, 0, 0x4e555c);
    roads += 1;
    for (const arm of used) {
      const neighbor = neighborIndex(city, cellX, cellY, arm.ox, arm.oz);
      const neighborCrest = neighbor === null ? crest : bridgeCrest(city, neighbor);
      const meetsRoad = neighbor !== null && isRoad(city, neighbor) && !isBridge(city, neighbor);
      const edge = meetsRoad ? ROAD_TOP : (crest + neighborCrest) / 2;
      const steps = 4;
      for (let step = 0; step < steps; step += 1) {
        const t = (step + 1) / steps;
        const height = crest + (edge - crest) * t;
        const along = CELL_SIZE * 0.5 * t;
        const length = CELL_SIZE * 0.5 / steps + 0.2;
        const sx = arm.alongX ? length : deck;
        const sz = arm.alongX ? deck : length;
        this.put(this.asphalt, roads, x + arm.ox * along, height, z + arm.oz * along, sx, 0.16, sz, 0, 0x4e555c);
        roads += 1;
        this.put(this.curbs, curbs, x + arm.ox * along, height + 0.16, z + arm.oz * along, arm.alongX ? length : deck + 0.7, 0.1, arm.alongX ? deck + 0.7 : length, 0, 0xc73e1d);
        curbs += 1;
      }
    }
    const northSouth = (mask & 0b0101) !== 0 && (mask & 0b1010) === 0;
    const side = northSouth ? 1 : 0;
    const tower = crest > 2.4 && (touchesLand(city, index) || (cellX + cellY) % 4 === 0);
    if (tower) {
      const gap = deck * 0.62;
      for (const sign of [-1, 1]) {
        const tx = x + (side === 0 ? 0 : sign * gap);
        const tz = z + (side === 0 ? sign * gap : 0);
        this.put(this.poles, poles, tx, crest + 6.2, tz, 0.85, 12.4, 0.85, 0, 0xc73e1d);
        poles += 1;
      }
      const beamY = crest + 11.4;
      this.put(this.cables, cables, x, beamY, z, northSouth ? deck * 1.35 : 0.7, 0.55, northSouth ? 0.7 : deck * 1.35, 0, 0xc73e1d);
      cables += 1;
      this.put(this.cables, cables, x, crest + 7.2, z, northSouth ? deck * 1.2 : 0.45, 0.35, northSouth ? 0.45 : deck * 1.2, 0, 0xc73e1d);
      cables += 1;
    } else if (crest > 2.2) {
      const gap = deck * 0.56;
      const hang = crest + 3.6;
      for (const sign of [-1, 1]) {
        const tx = x + (side === 0 ? 0 : sign * gap);
        const tz = z + (side === 0 ? sign * gap : 0);
        this.put(this.poles, poles, tx, (crest + hang) / 2, tz, 0.12, hang - crest, 0.12, 0, 0xd7c7a4);
        poles += 1;
        this.put(this.cables, cables, tx, hang, tz, side === 0 ? 0.16 : CELL_SIZE * 0.55, 0.16, side === 0 ? CELL_SIZE * 0.55 : 0.16, 0, 0xc73e1d);
        cables += 1;
      }
    }
    return { curbs, roads, poles, cables };
  }

  private asphaltColor(load: number): number {
    const heat = Math.min(1, (load / 255) * (0.35 + this.streetActivity * 1.15));
    this.tint.setRGB(0.22 + heat * 0.2, 0.23 - heat * 0.04, 0.26 - heat * 0.05);
    return this.tint.getHex();
  }

  private put(
    mesh: THREE.InstancedMesh,
    slot: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    color: number,
  ): void {
    slot = this.remapStaticSlot(mesh, slot);
    this.lastPutSlot = slot;
    if (this.paintCell >= 0 && !this.replayingStatic && !this.innerStaticPut) {
      this.staticCellOps[this.paintCell]!.push({ t: "put", mesh, slot, x, y, z, sx, sy, sz, rotY, color });
    }
    // Tens of thousands of these per build click: write the turned box straight into the buffer
    const m = mesh.instanceMatrix.array;
    const o = slot * 16;
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    m[o] = c * sx; m[o + 1] = 0; m[o + 2] = -s * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = s * sz; m[o + 9] = 0; m[o + 10] = c * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    mesh.setColorAt(slot, linearColor(color));
    if (this.greenery.recording) this.greenery.note(mesh, slot);
  }

  /** Lichtkreis am Boden, der sich der Neigung des Geländes anpasst. */
  private putPool(city: CityState, slot: number, x: number, y: number, z: number, wide: number, deep: number, color: number): void {
    const [dx, dz] = [wide * 0.28, deep * 0.28];
    const slopeX = (cityGroundY(city, x + dx, z) - cityGroundY(city, x - dx, z)) / (2 * dx);
    const slopeZ = (cityGroundY(city, x, z + dz) - cityGroundY(city, x, z - dz)) / (2 * dz);
    this.putEuler(this.lampPools, slot, x, y, z, wide, 1, deep, -Math.atan(slopeZ), 0, Math.atan(slopeX), color);
  }

  private putEuler(
    mesh: THREE.InstancedMesh,
    slot: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx: number,
    ry: number,
    rz: number,
    color: number,
  ): void {
    slot = this.remapStaticSlot(mesh, slot);
    this.lastPutSlot = slot;
    if (this.paintCell >= 0 && !this.replayingStatic && !this.innerStaticPut) {
      this.staticCellOps[this.paintCell]!.push({ t: "euler", mesh, slot, x, y, z, sx, sy, sz, rx, ry, rz, color });
    }
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(slot, this.dummy.matrix);
    mesh.setColorAt(slot, linearColor(color));
    if (this.greenery.recording) this.greenery.note(mesh, slot);
    this.dummy.rotation.set(0, 0, 0);
  }

  /**
   * 0.135 combined utility line: one pole per line cell on a consistent side (east of N–S runs, south of
   * E–W runs, south-east at corners/junctions → always the same sidewalk side along a road), wires pole to
   * pole toward the east and south neighbours with a slight sag (two pieces). Heights follow the road
   * corner surfaces of 0.133, so poles stand on the road/sidewalk surface on slopes.
   */
  /**
   * 0.161: Never place a utility pole on a road crossing, intersection or bridge — wires span cleanly overhead
   * from side to side. When a utility line runs straight along a road, poles stand strictly on the outer verge
   * (UTILITY_ROAD_VERGE = 4.72, completely outside the ±3.9 asphalt and ±4.6 curb) every 2nd cell.
   */
  /** A building stands on the line: it passes the supply on itself, poles and wires end beside it. */
  private onUtility(city: CityState, index: number): boolean {
    return !isRoad(city, index) && (city.levels[index]! > 0 || (city.services[index] !== ServiceKind.None && city.services[index] !== ServiceKind.Lamp));
  }

  private hasUtilityPole(city: CityState, index: number): boolean {
    if (!isLine(city, index) && !isPipe(city, index)) return false;
    // Below an avenue the lines run in the ground
    if (isAvenue(city, index)) return false;
    // 0.164: Never place overhead utility poles in open water, on bridges, or inside harbor basins.
    if (isWater(city, index) || isBridge(city, index)) return false;
    if (city.services[index] === ServiceKind.Harbor || this.onUtility(city, index)) return false;
    if (!isRoad(city, index)) return true;
    const lineMask = (city.lines[index] | city.pipes[index]) & 0b1111;
    const straightNS = lineMask === 0b0101;
    const straightEW = lineMask === 0b1010;
    if (!straightNS && !straightEW) return true; // corner, T-junction, 4-way or dead-end needs an outer-verge anchor
    const roadMask = city.roads[index] & 0b1111;
    // Crossing a perpendicular road arm, an intersection, or an isolated road tile -> ZERO pole on the road!
    if (straightNS && ((roadMask & 0b1010) !== 0 || roadMask === 0)) return false;
    if (straightEW && ((roadMask & 0b0101) !== 0 || roadMask === 0)) return false;
    // Running straight along the same road axis: place outer-verge pole on alternating cells for an airy look.
    const { x, y } = cellCoords(city, index);
    return (x + y) % 2 === 0;
  }

  private utilityPole(city: CityState, index: number): { x: number; y: number; z: number; top: number; armX: number; armZ: number } {
    const { x, y } = cellCoords(city, index);
    const world = cellToWorld(city, x, y);
    const onRoad = isRoad(city, index);
    const offset = onRoad ? UTILITY_ROAD_VERGE : UTILITY_SIDE;
    const mask = (city.lines[index] | city.pipes[index]) & 0b1111;
    const vertical = (mask & 0b0101) !== 0;
    const horizontal = (mask & 0b1010) !== 0;
    let ox = 0;
    let oz = 0;
    if (onRoad) {
      const roadMask = city.roads[index] & 0b1111;
      const roadNS = (roadMask & 0b0101) !== 0;
      const roadEW = (roadMask & 0b1010) !== 0;
      if (roadNS && roadEW) {
        // Intersection corner: outer grass/verge corner strictly outside all 4 road arms & curbs.
        ox = offset;
        oz = offset;
      } else if (roadEW) {
        // E–W road: always push pole off the asphalt onto the south verge.
        oz = offset;
        if (vertical && horizontal) ox = offset;
      } else if (roadNS) {
        // N–S road: always push pole off the asphalt onto the east verge.
        ox = offset;
        if (vertical && horizontal) oz = offset;
      } else {
        ox = offset;
        oz = offset;
      }
    } else if (vertical && horizontal) {
      ox = offset;
      oz = offset;
    } else if (horizontal) oz = offset;
    else ox = offset;
    const px = world.x + ox;
    const pz = world.z + oz;
    let ground = onRoad
      ? Math.max(cityGroundY(city, px, pz), roadSurfaceAt(roadCellCorners(city, x, y), ox, oz) - 0.12)
      : roadSurfaceAt(roadCellCorners(city, x, y), ox, oz);
    if (isWater(city, index) && !isBridge(city, index)) ground = Math.max(ground, BOAT_SEA_Y);
    const top = ground + UTILITY_POLE_HEIGHT;
    // Crossarm across the wires: N–S run → arm along x; E–W run → arm along z; corners → diagonal.
    let armX = 1;
    let armZ = 0;
    if (vertical && horizontal) {
      armX = Math.SQRT1_2;
      armZ = Math.SQRT1_2;
    } else if (horizontal) {
      armX = 0;
      armZ = 1;
    }
    return { x: px, y: ground, z: pz, top, armX, armZ };
  }

  private layUtility(city: CityState, index: number, poles: number, cables: number): { poles: number; cables: number } {
    if (!this.hasUtilityPole(city, index)) return { poles, cables };
    const pole = this.utilityPole(city, index);
    const poleHeight = pole.top - pole.y;
    // Pole shaft (cylinder geometry is 1 unit tall, centred).
    if ((growInstances(this.poles, poles), poles < this.poles.instanceMatrix.count)) {
      this.put(this.poles, poles, pole.x, pole.y + poleHeight / 2, pole.z, 0.26, poleHeight, 0.26, 0, 0x6b4a2c);
      poles += 1;
    }
    // Crossarm.
    const armYaw = Math.atan2(pole.armX, pole.armZ);
    if ((growInstances(this.cables, cables), cables < this.cables.instanceMatrix.count)) {
      this.put(this.cables, cables, pole.x, pole.top - 0.25, pole.z, 0.14, 0.14, 1.5, armYaw, 0x5a3b22);
      cables += 1;
    }
    const { x, y } = cellCoords(city, index);
    const live = (city.utility[index] & (POWER_BIT | WATER_BIT)) !== 0;
    const wireColor = live ? 0x4a3322 : 0x6a6258;
    const selfMask = (city.lines[index] | city.pipes[index]) & 0b1111;
    for (const [dx, dy, dirBit] of [[1, 0, 2], [0, 1, 4]] as const) {
      if ((selfMask & dirBit) === 0) continue;
      let nx = x + dx;
      let ny = y + dy;
      if (nx >= city.width || ny >= city.height) continue;
      let next = cellIndex(city, nx, ny);
      if (!isLine(city, next) && !isPipe(city, next)) continue;
      // 0.164: Utilities run subsea/underground across harbor basins, open water and bridges — never drape messy cables over them.
      if (city.services[next] === ServiceKind.Harbor || isWater(city, next) || isBridge(city, next)) continue;
      // Skip over pole-less straight road/crossing cells (max 3 cells) to the next anchor pole.
      let steps = 1;
      let maxClearY = -Infinity;
      while (!this.hasUtilityPole(city, next)) {
        if (steps >= 3 || city.services[next] === ServiceKind.Harbor || this.onUtility(city, next) || isWater(city, next) || isBridge(city, next)) {
          next = -1;
          break;
        }
        const surfY = roadSurfaceAt(roadCellCorners(city, nx, ny), 0, 0);
        if (surfY > maxClearY) maxClearY = surfY;
        nx += dx;
        ny += dy;
        if (nx >= city.width || ny >= city.height) {
          next = -1;
          break;
        }
        next = cellIndex(city, nx, ny);
        if (!isLine(city, next) && !isPipe(city, next)) {
          next = -1;
          break;
        }
        steps += 1;
      }
      if (next < 0) continue;
      const other = this.utilityPole(city, next);
      const armDot = pole.armX * other.armX + pole.armZ * other.armZ;
      const segs = steps > 1 ? 4 : 2;
      for (const side of [-1, 1]) {
        const otherSide = armDot < 0 ? -side : side;
        const ax = pole.x + pole.armX * 0.6 * side;
        const az = pole.z + pole.armZ * 0.6 * side;
        const bx = other.x + other.armX * 0.6 * otherSide;
        const bz = other.z + other.armZ * 0.6 * otherSide;
        const ay = pole.top - 0.32;
        const by = other.top - 0.32;
        const span = Math.hypot(bx - ax, bz - az);
        const sag = Math.min(steps > 1 ? 0.62 : 0.45, (steps > 1 ? 0.032 : 0.048) * span);
        const minY = maxClearY > -Infinity ? maxClearY + 3.85 : -Infinity;
        let px = ax;
        let py = ay;
        let pz = az;
        for (let s = 1; s <= segs; s += 1) {
          const t = s / segs;
          const qx = ax + (bx - ax) * t;
          const qz = az + (bz - az) * t;
          const drop = 4 * t * (1 - t) * sag;
          const qy = Math.max(minY, ay + (by - ay) * t - drop);
          if ((growInstances(this.cables, cables), cables < this.cables.instanceMatrix.count)) {
            cables = this.wirePiece(cables, px, py, pz, qx, qy, qz, wireColor);
          }
          px = qx;
          py = qy;
          pz = qz;
        }
      }
    }
    return { poles, cables };
  }

  /** Straight box between two points (the box geometry is 1 unit along each axis, centred). */
  private wirePiece(slot: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return slot;
    this.dummy.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    this.dummy.quaternion.setFromUnitVectors(WIRE_AXIS, this.wireDir.set(dx / len, dy / len, dz / len));
    this.dummy.scale.set(0.07, 0.07, len);
    this.dummy.updateMatrix();
    this.cables.setMatrixAt(slot, this.dummy.matrix);
    this.tint.set(color);
    this.cables.setColorAt(slot, this.tint);
    return slot + 1;
  }

  private layRoad(x: number, z: number, mask: number, color: number, curbs: number, roads: number, gy = 0): { curbs: number; roads: number } {
    const arms = [
      { bit: 1, ox: 0, oz: -1, wide: false },
      { bit: 2, ox: 1, oz: 0, wide: true },
      { bit: 4, ox: 0, oz: 1, wide: false },
      { bit: 8, ox: -1, oz: 0, wide: true },
    ];
    const slab = (slotMesh: THREE.InstancedMesh, slot: number, ox: number, oz: number, sx: number, sz: number, y: number, height: number, paint: number) => {
      this.put(slotMesh, slot, x + ox * CELL_SIZE * 0.25, gy + y, z + oz * CELL_SIZE * 0.25, sx, height, sz, 0, paint);
    };
    slab(this.curbs, curbs, 0, 0, CELL_SIZE * 0.92, CELL_SIZE * 0.92, 0.05, 0.1, 0xd2c8b4);
    curbs += 1;
    slab(this.asphalt, roads, 0, 0, CELL_SIZE * 0.78, CELL_SIZE * 0.78, 0.11, 0.12, color);
    roads += 1;
    for (const arm of arms) {
      if ((mask & arm.bit) === 0) continue;
      const span = CELL_SIZE * 0.5;
      const curbWidth = CELL_SIZE * 0.92;
      const roadWidth = CELL_SIZE * 0.78;
      const sx = arm.wide ? span : curbWidth;
      const sz = arm.wide ? curbWidth : span;
      const ax = arm.wide ? span : roadWidth;
      const az = arm.wide ? roadWidth : span;
      slab(this.curbs, curbs, arm.ox, arm.oz, sx, sz, 0.05, 0.1, 0xd2c8b4);
      curbs += 1;
      slab(this.asphalt, roads, arm.ox, arm.oz, ax, az, 0.11, 0.12, color);
      roads += 1;
    }
    return { curbs, roads };
  }

  /** Buildings with a look of their own get a mesh when the first one is seen, and more room when many share it. */
  private lookedMesh(key: string, slot: number): THREE.InstancedMesh {
    const old = this.models.get(key);
    if (old && slot < old.instanceMatrix.count) return old;
    const room = old ? old.instanceMatrix.count * 4 : 8;
    const mesh = new THREE.InstancedMesh(old?.geometry ?? buildLookedModel(key).geometry, this.buildingMat, room);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
    mesh.castShadow = this.models.get("cottage")!.castShadow;
    mesh.receiveShadow = this.models.get("cottage")!.receiveShadow;
    mesh.count = 0;
    if (old) {
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      mesh.instanceColor.array.set(old.instanceColor!.array);
      for (const birth of this.birthSlots) if (birth.mesh === old) birth.mesh = mesh;
      this.dropLooked(key, old, false);
    }
    this.models.set(key, mesh);
    this.lookedKeys.add(key);
    this.shadowCasters.push(mesh);
    if (this.solids.length > 0) this.solids.push({ mesh, building: true });
    this.scene.add(mesh);
    return mesh;
  }
  private readonly lookedKeys = new Set<string>();

  private dropLooked(key: string, mesh: THREE.InstancedMesh, whole = true): void {
    this.scene.remove(mesh);
    const shadow = this.shadowCasters.indexOf(mesh);
    if (shadow >= 0) this.shadowCasters.splice(shadow, 1);
    const solid = this.solids.findIndex((entry) => entry.mesh === mesh);
    if (solid >= 0) this.solids.splice(solid, 1);
    mesh.dispose();
    if (!whole) return;
    mesh.geometry.dispose();
    this.models.delete(key);
    this.modelSlot.delete(key);
    this.outlineCache.delete(key);
    this.lookedKeys.delete(key);
  }

  /** From its own garden the small model of the house in the town would stand in the picture twice: hidden that long. -1 = show all. */
  hideLot(cell: number): void {
    const draw = (at: number, size: number): void => {
      for (const op of this.staticCellOps[at] ?? []) {
        if (op.t !== "model" || op.slot === undefined) continue;
        const mesh = this.models.get(op.key);
        if (!mesh || Math.abs(Math.abs(mesh.instanceMatrix.array[op.slot * 16 + 5]!) - size) < 1e-4) continue;
        this.put(mesh, op.slot, op.x, op.y, op.z, size, size, size, op.rotY, op.color);
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.needsUpdate = true;
        this.shadowAt.dirty = true;
      }
    };
    if (this.hiddenLot >= 0 && this.hiddenLot !== cell) draw(this.hiddenLot, 1);
    this.hiddenLot = cell;
    this.gardens.hidden = cell;
    if (cell >= 0) draw(cell, 0.0001);
  }
  private hiddenLot = -1;

  private placeModel(key: string, x: number, z: number, color: number, cell = -1, y = 0, rotY = 0): void {
    if (this.paintCell >= 0 && !this.replayingStatic) {
      this.staticCellOps[this.paintCell]!.push({ t: "model", key, x, z, color, cell, y, rotY });
    }
    this.innerStaticPut = true;
    try {
      const slot = this.modelSlot.get(key) ?? 0;
      const instances = madeWhenSeen(key) ? this.lookedMesh(key, this.staticPartial ? 0 : slot) : this.models.get(key);
      if (!instances) return;
      if (!this.staticPartial && slot >= 700) return;
      const base = key === "tierparkSmall" ? 0.335 : 1;
      const scale = (cell >= 0 ? this.birthScale(cell) : 1) * base;
      this.put(instances, slot, x, y, z, scale, scale * this.riseOf(cell), scale, rotY, color);
      const live = this.lastPutSlot;
      const modelOp = this.paintCell >= 0 && !this.replayingStatic ? this.staticCellOps[this.paintCell]!.at(-1) : undefined;
      if (modelOp && modelOp.t === "model") modelOp.slot = live;
      if (OUTLINE_KEYS.has(key.split("|")[0]!)) this.outlinePlacements.push({ key, x, y, z, scale, rotY, cell: this.paintCell });
      if (cell >= 0 && this.births.has(cell)) this.birthSlots.push({ mesh: instances, slot: live, x, y, z, rotY, color, cell, base });
      if (!this.staticPartial) this.modelSlot.set(key, slot + 1);
    } finally {
      this.innerStaticPut = false;
    }
  }

  /** Everything standing on the lots, for walking and riding between it. Park, zoo and skate park have rules of their own. */
  solidMeshes(): SolidMesh[] {
    if (this.solids.length === 0) {
      for (const [key, mesh] of this.models) if (!OWN_RULES.has(key)) this.solids.push({ mesh, building: true });
      for (const mesh of [
        this.yardHedges, this.yardFences, this.backyardTables, this.backyardBeds, this.backyardSheds, this.backyardGrills, this.upgradePools,
        this.upgradePavilions, this.upgradeGarages, this.upgradeGreenhouses, this.upgradeSitesP1, this.upgradeSitesP2, this.upgradeSitesP3, this.streetShelters, this.streetPlanters,
      ]) this.solids.push({ mesh });
      for (const mesh of this.avenues.trees) this.solids.push({ mesh, trunk: true });
      for (const mesh of [...this.funpark.meshes, ...this.skiResort.stationWalls]) this.solids.push({ mesh, building: true });
      this.solids.push(...this.coast.solids, { mesh: this.backyardTrees, trunk: true });
      for (const mesh of this.treeMeshes.values()) this.solids.push({ mesh, round: 0.5 });
      this.fixedSolids = this.solids.length;
    }
    // Fences come and go by kind
    this.solids.length = this.fixedSolids;
    this.solids.push(...this.fences.solids);
    return this.solids;
  }
  private readonly solids: SolidMesh[] = [];
  private fixedSolids = 0;
  /** Graffiti on the walls. */
  readonly wallTags = new WallTags();

  /** The city on screen, the one the drawn models belong to. */
  shownCity(): CityState | null {
    return this.shown ?? null;
  }

  /** 0.168: Render completed 3D house upgrades & active mini construction sites with yellow-helmet workers. */
  private placeHouseUpgrades(
    city: CityState,
    cell: number,
    key: string,
    wx: number,
    bY: number,
    wz: number,
    rotY: number,
    counts: { pools: number; solars: number; pavilions: number; garages: number; greenhouses: number; sitesP1: number; sitesP2: number; sitesP3: number },
  ): void {
    const upgs = houseUpgradesAt(city, cell);
    const jobs = houseJobsAt(city, cell);
    if (upgs.length === 0 && jobs.length === 0) return;

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const worldOf = (lx: number, lz: number) => {
      const x = wx + lx * cos + lz * sin;
      const z = wz - lx * sin + lz * cos;
      // Never below the lawn of the lot, which lies level even on a slope
      return { x, y: Math.max(cityGroundY(city, x, z), bY + 0.03) - 0.02, z };
    };

    const base = baseKey(key);
    const shift = homeShift(base);

    for (const id of upgs) {
      if (id === "pool" && counts.pools < 400) {
        // 0.172: Generous human-scale backyard swimming pool (4.15 × 2.30) centered cleanly in rear garden
        const at = UPGRADE_SPOTS.pool;
        const p = worldOf(at.x, at.z);
        this.put(this.upgradePools, counts.pools++, p.x, p.y, p.z, 0.98, 0.98, 0.98, rotY, 0xffffff);
        const swim = worldOf(at.x - 0.47, at.z);
        this.backyardSpots.push({ cell, x: swim.x, y: swim.y + 0.02, z: swim.z, yaw: rotY, kind: "pool_swim" });
        const lounge = worldOf(at.x + 1.49, at.z + 0.08);
        this.backyardSpots.push({ cell, x: lounge.x, y: lounge.y + 0.02, z: lounge.z, yaw: rotY, kind: "pool_lounge" });
      } else if (id === "solar" && counts.solars < 400) {
        const m = solarMount(key);
        const p = worldOf(m.x + shift.x, m.z + shift.z);
        // First the tilt of the roof, then the house turns with it
        this.dummy.rotation.order = "YXZ";
        this.putEuler(this.upgradeSolars, counts.solars++, p.x, bY + m.y, p.z, m.scale, m.scale, m.scale, m.tilt, rotY + (m.turn ?? 0), 0, 0xffffff);
        this.dummy.rotation.order = "XYZ";
      } else if (id === "pavilion" && counts.pavilions < 400) {
        const p = worldOf(UPGRADE_SPOTS.pavilion.x, UPGRADE_SPOTS.pavilion.z);
        this.put(this.upgradePavilions, counts.pavilions++, p.x, p.y, p.z, 1.0, 1.0, 1.0, rotY, 0xffffff);
        this.backyardSpots.push({ cell, x: p.x, y: p.y + 0.2, z: p.z, yaw: rotY, kind: "pavilion" });
      } else if (id === "garage" && counts.garages < 400) {
        // Fits between the wall and the lot next door
        const narrow = base === "apartments";
        const gs = narrow ? 0.86 : 0.93;
        const p = worldOf(narrow ? 3.95 : 3.74, 0.95);
        this.put(this.upgradeGarages, counts.garages++, p.x, p.y, p.z, narrow ? 0.76 : gs, gs, gs, rotY, 0xffffff);
      } else if (id === "greenhouse" && counts.greenhouses < 400) {
        const p = worldOf(UPGRADE_SPOTS.greenhouse.x, UPGRADE_SPOTS.greenhouse.z);
        this.put(this.upgradeGreenhouses, counts.greenhouses++, p.x, p.y, p.z, 1.0, 1.0, 1.0, rotY, 0xffffff);
        this.backyardSpots.push({ cell, x: p.x, y: p.y + 0.04, z: p.z, yaw: rotY, kind: "greenhouse" });
      }
    }

    for (const job of jobs) {
      if (job.status === "driving_to_site") continue;
      const phase = constructionJobPhase(job);
      const site = computeSitePlacement(job.upgrade);
      const p = worldOf(site.lx, site.lz);
      const siteYaw = rotY + site.localYaw;
      if (phase === 1 && counts.sitesP1 < 200) {
        this.put(this.upgradeSitesP1, counts.sitesP1++, p.x, p.y, p.z, 1.0, 1.0, 1.0, siteYaw, 0xffffff);
      } else if (phase === 2 && counts.sitesP2 < 200) {
        this.put(this.upgradeSitesP2, counts.sitesP2++, p.x, p.y, p.z, 1.0, 1.0, 1.0, siteYaw, 0xffffff);
      } else if (phase === 3 && counts.sitesP3 < 200) {
        this.put(this.upgradeSitesP3, counts.sitesP3++, p.x, p.y, p.z, 1.0, 1.0, 1.0, siteYaw, 0xffffff);
      }
      // 0.199: Distinct construction workers safely clamped within lot bounds & clear of house walls
      for (const worker of computeSiteWorkers(cell, job.upgrade)) {
        const wp = worldOf(worker.lx, worker.lz);
        this.backyardSpots.push({
          cell,
          x: wp.x,
          y: wp.y + 0.02,
          z: wp.z,
          yaw: rotY + worker.localYaw,
          kind: "builder",
          workerName: job.workerName,
          role: worker.role,
          outfit: worker.outfit,
          helmetColor: worker.helmetColor,
          phase: worker.phase,
        });
      }
    }
  }

  /** Lawn and drive every home keeps free; with the garden upgrade also fences, beds, terrace and trees. */
  private placeHomeGarden(
    city: CityState,
    cell: number,
    wx: number,
    wz: number,
    rotY: number,
    cx: number,
    cy: number,
    counts: { lots: number; hedges: number; fences: number; flowers: number; patios: number; tables: number; beds: number; trees: number; sheds: number; grills: number; pools: number; solars: number; pavilions: number; garages: number; greenhouses: number; sitesP1: number; sitesP2: number; sitesP3: number },
  ): void {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    if (counts.lots < 2600) this.put(this.homeLots, counts.lots++, wx, this.heightOf(cell) + 0.03, wz, 1, 1, 1, rotY, 0xffffff);
    const upgs = houseUpgradesAt(city, cell);
    if (!upgs.includes("garden")) return;
    const lawn = this.heightOf(cell) + 0.06;
    const pools: Record<GardenItem, [THREE.InstancedMesh, keyof typeof counts, number]> = {
      hedge: [this.yardHedges, "hedges", 1800],
      fence: [this.yardFences, "fences", 1800],
      flowers: [this.yardFlowers, "flowers", 900],
      patio: [this.backyardPatios, "patios", 900],
      table: [this.backyardTables, "tables", 700],
      bed: [this.backyardBeds, "beds", 700],
      tree: [this.backyardTrees, "trees", 700],
      shed: [this.backyardSheds, "sheds", 500],
      grill: [this.backyardGrills, "grills", 600],
    };
    const taken = [...upgs, ...houseJobsAt(city, cell).map((job) => job.upgrade)];
    for (const piece of gardenPlan(scatter(cx * 17 + 11, cy * 23 + 5), taken)) {
      const [mesh, field, cap] = pools[piece.kind];
      if (counts[field] >= cap) continue;
      const x = wx + piece.x * cos + piece.z * sin;
      const z = wz - piece.x * sin + piece.z * cos;
      const y = Math.max(cityGroundY(city, x, z), lawn);
      this.put(mesh, counts[field]++, x, y - 0.03, z, piece.scale, piece.scale, piece.scale, rotY + piece.yaw, 0xffffff);
      if (piece.kind === "grill" || piece.kind === "table" || piece.kind === "bed") this.backyardSpots.push({ cell, x, y, z, yaw: rotY + piece.yaw, kind: piece.kind });
    }
  }

  /** 0.161: a flower tub and a hedge beside some shops. */
  private placeShopYard(
    city: CityState,
    wx: number,
    wz: number,
    rotY: number,
    cx: number,
    cy: number,
    counts: { lots: number; hedges: number; fences: number; flowers: number; patios: number; tables: number; beds: number; trees: number; sheds: number; grills: number; pools: number; solars: number; pavilions: number; garages: number; greenhouses: number; sitesP1: number; sitesP2: number; sitesP3: number },
  ): void {
    const seed = scatter(cx * 17 + 11, cy * 23 + 5);
    const put = (mesh: THREE.InstancedMesh, slot: number, lx: number, lz: number, yaw: number, scale: number) => {
      const x = wx + lx * Math.cos(rotY) + lz * Math.sin(rotY);
      const z = wz - lx * Math.sin(rotY) + lz * Math.cos(rotY);
      this.put(mesh, slot, x, cityGroundY(city, x, z) - 0.03, z, scale, scale, scale, rotY + yaw, 0xffffff);
    };
    // Keep clear of the shop's bistro table (-2.45, +3.22) and built-in planter (+3.22, +2.86)
    if (seed % 3 !== 2 && counts.flowers < 900) put(this.yardFlowers, counts.flowers++, 3.35, 4.24, 0, 0.9);
    if ((seed & 2) !== 0 && counts.hedges < 1800) put(this.yardHedges, counts.hedges++, -4.26, -0.4, Math.PI / 2, 0.92);
  }

  /** 0.161: true if an orthogonal neighbour is water. */
  private hasWaterNeighbor(city: CityState, x: number, y: number): boolean {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      if (isWater(city, cellIndex(city, nx, ny))) return true;
    }
    return false;
  }

  /** 0.161 + 0.175: lakeside & sheltered-coastline reeds, rounded stones and larger wooden piers. */
  private placeShoreDetails(
    city: CityState,
    x: number,
    y: number,
    wx: number,
    wz: number,
    biome: string,
    onBeach: boolean,
    pierCells: Set<number>,
    reeds: number,
    piers: number,
    stones: number,
  ): { reeds: number; piers: number; stones: number } {
    const dir = waterDir(city, x, y);
    const h = scatter(x * 13 + 7, y * 19 + 3);
    const tx = -dir.dy;
    const tz = dir.dx;
    const along = ((h % 7) - 3) * 0.7;
    const edgeX = wx + dir.dx * 2.55 + tx * along * 0.75;
    const edgeZ = wz + dir.dy * 2.55 + tz * along * 0.75;
    const edgeY = cityGroundY(city, edgeX, edgeZ);
    const roll = h % 100;

    // 0.175: Larger, realistically proportioned wooden pier (shared deterministic placement with bulldoze support).
    const idx = cellIndex(city, x, y);
    const pierInfo = piers < 80 ? hasShorePierAt(city, idx) : null;
    if (pierInfo) {
      const pierYaw = Math.atan2(pierInfo.dx, pierInfo.dy);
      const pierX = wx + pierInfo.dx * 4.4;
      const pierZ = wz + pierInfo.dy * 4.4;
      const bankY = cityGroundY(city, wx + pierInfo.dx * 3.0, wz + pierInfo.dy * 3.0);
      const deckY = Math.max(BOAT_SEA_Y + 0.5, Math.min(bankY + 0.18, BOAT_SEA_Y + 0.86));
      this.put(this.shorePiers, piers, pierX, deckY, pierZ, 1, 1, 1, pierYaw, 0xffffff);
      pierCells.add(idx);
      piers += 1;
      return { reeds, piers, stones };
    }

    // Gentle lakeside / cove cattail reed tufts (biome-harmonious)
    const reedChance = onBeach ? 28 : biome === "arid" ? 36 : 58;
    if (roll < reedChance && reeds < 420 && edgeY < 2.2) {
      const reedTint =
        biome === "arid" ? 0xb4d67c
        : biome === "alpine" ? 0xbcd4c4
        : biome === "tropical" ? 0xc0ec88
        : biome === "archipelago" ? 0xd4e8a8
        : 0xffffff;
      const sc = 0.85 + ((h >>> 4) % 4) * 0.14;
      this.put(this.shoreReeds, reeds, edgeX, Math.max(BOAT_SEA_Y - 0.08, edgeY - 0.08), edgeZ, sc, sc * 1.05, sc, (h % 12) * 0.52, reedTint);
      reeds += 1;
    } else if (!onBeach && roll < 88 && stones < 260 && edgeY < 2.4) {
      const stoneTint =
        biome === "arid" ? 0xf0cfa6
        : biome === "alpine" ? 0xd2dae2
        : biome === "tropical" ? 0xf4ead6
        : 0xffffff;
      const sc = 0.78 + ((h >>> 3) % 5) * 0.16;
      this.put(this.beachStones, stones, edgeX, Math.max(BOAT_SEA_Y - 0.04, edgeY - 0.05), edgeZ, sc, sc * 0.9, sc, (h % 10) * 0.62, stoneTint);
      stones += 1;
    }
    return { reeds, piers, stones };
  }

  /** 0.142: miniature roof details (HVAC, terrace planters, antennas) & street-facing awnings fitted to actual model bounds. */
  private placeBuildingDetails(
    key: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    cx: number,
    cy: number,
    details: number,
    masts: number,
  ): { details: number; masts: number } {
    // 0.153–0.154: handcrafted studio models carry their own bespoke awnings, dormers, skylights & roof silhouettes.
    const base = baseKey(key);
    if (
      base === "cottage" || base === "apartments" || base === "tower" ||
      base === "shop" || base === "office" || base === "mall" ||
      base === "workshop" || base === "factory" || base === "plant"
    ) {
      return { details, masts };
    }
    const instances = this.models.get(key);
    if (!instances) return { details, masts };
    const geo = instances.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox;
    if (!box) return { details, masts };
    const h = box.max.y;
    const hw = Math.max(0.8, (box.max.x - box.min.x) * 0.5);
    const hd = Math.max(0.8, (box.max.z - box.min.z) * 0.5);
    const seed = scatter(cx * 11 + 5, cy * 13 + 7);
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const placeLocal = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, col: number, tiltX = 0) => {
      if (details >= 1400) return;
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      if (tiltX !== 0) this.putEuler(this.roofDetails, details, wx, y + ly, wz, sx, sy, sz, tiltX, rotY, 0, col);
      else this.put(this.roofDetails, details, wx, y + ly, wz, sx, sy, sz, rotY, col);
      details += 1;
    };

    // Street-facing awning on shops, malls, apartments and some cottages.
    if (key === "shop" || key === "mall" || (key === "apartments" && seed % 2 === 0) || (key === "cottage" && seed % 3 === 0)) {
      const awningColor = AWNING_COLORS[seed % AWNING_COLORS.length]!;
      const awW = Math.min(hw * 1.15, key === "mall" ? 4.2 : 2.6);
      const awY = key === "cottage" ? 2.15 : 2.35;
      placeLocal(0, awY, hd + 0.36, awW, 0.14, 0.88, awningColor, 0.28);
    }

    // Flat-roof details (HVAC units, rooftop terrace planters, slender masts) — skip gabled cottages & apartments.
    if (key !== "cottage" && key !== "apartments") {
      const roofY = h;
      // HVAC / vent box
      const hx = ((seed % 3) - 1) * hw * 0.38;
      const hz = (((seed >> 2) % 3) - 1) * hd * 0.35;
      placeLocal(hx, roofY + 0.26, hz, 0.95, 0.5, 0.78, seed % 2 === 0 ? 0xd8d2c6 : 0xc2c6cc);
      if (hw > 2.2 && (seed & 1) === 0) {
        placeLocal(hx + 0.95, roofY + 0.20, hz - 0.1, 0.58, 0.38, 0.58, 0xb8bec6);
      }
      // Rooftop terrace planter on residential/commercial roofs
      if ((key === "apartments" || key === "office" || key === "mall" || key === "shop") && seed % 3 !== 0) {
        const px = -hx * 0.85;
        const pz = -hz * 0.85;
        placeLocal(px, roofY + 0.18, pz, 1.15, 0.34, 0.62, 0xc87454);
        placeLocal(px, roofY + 0.44, pz, 1.0, 0.26, 0.48, 0x628a4c);
      }
      // Slender antenna / mast on taller buildings
      if ((key === "tower" || key === "office" || key === "apartments" || key === "mall" || key === "plant") && seed % 2 === 0 && masts < 400) {
        const mx = hw * 0.34;
        const mz = -hd * 0.32;
        const mh = key === "tower" ? 3.2 : 2.1;
        const wx = x + mx * cos + mz * sin;
        const wz = z - mx * sin + mz * cos;
        this.put(this.roofMasts, masts, wx, y + roofY + mh * 0.5, wz, 1, mh, 1, 0, 0x8a929e);
        masts += 1;
      }
    }
    return { details, masts };
  }

  /** 0.142: merge architectural EdgesGeometry segments for all placed buildings into one LineSegments buffer. */
  private rebuildBuildingOutlines(): void {
    const MAX_FLOATS = 360_000; // 60,000 segments max — light on iPhone 11 Safari
    let total = 0;
    const chunks: Array<{ segs: Float32Array; x: number; y: number; z: number; scale: number; rotY: number }> = [];
    for (const p of this.outlinePlacements) {
      if (this.rising.has(p.cell)) continue;
      let segs = this.outlineCache.get(p.key);
      if (!segs) {
        const instances = this.models.get(p.key);
        if (!instances) continue;
        segs = extractCleanEdges(instances.geometry, 36, 0.30);
        this.outlineCache.set(p.key, segs);
      }
      if (total + segs.length > MAX_FLOATS) break;
      chunks.push({ segs, ...p });
      total += segs.length;
    }
    const prev = this.buildingOutlines.geometry;
    const geo = new THREE.BufferGeometry();
    if (total > 0) {
      const out = new Float32Array(total);
      let cursor = 0;
      for (const c of chunks) {
        const cos = Math.cos(c.rotY) * c.scale;
        const sin = Math.sin(c.rotY) * c.scale;
        const sy = c.scale;
        const s = c.segs;
        for (let i = 0; i < s.length; i += 3) {
          const lx = s[i]!;
          const ly = s[i + 1]!;
          const lz = s[i + 2]!;
          out[cursor] = c.x + lx * cos + lz * sin;
          out[cursor + 1] = c.y + ly * sy;
          out[cursor + 2] = c.z - lx * sin + lz * cos;
          cursor += 3;
        }
      }
      geo.setAttribute("position", new THREE.BufferAttribute(out, 3));
    }
    this.buildingOutlines.geometry = geo;
    prev.dispose();
  }

  /** Kenney road tiles arrived: build one instanced mesh per piece (with ramp attribute) and redraw. */
  private async installRoadTiles(): Promise<void> {
    await loadRoadTiles();
    if (!externalRoadTilesReady() || this.roadTilesReady) return;
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
attribute vec4 aRoadCorner;
attribute float aRoadDiag;
uniform float uRoadDeckSplit;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
{
  // Seam-free roads: follow the terrain triangles through the tile's four local corners
  // (aRoadCorner: NW, NE, SE, SW offsets). Ground cells split along the NW–SE diagonal;
  // odd quarter turns make that the local NE–SW diagonal (aRoadDiag = 1).
  float u = clamp(position.x / 10.0 + 0.5, 0.0, 1.0);
  float v = clamp(position.z / 10.0 + 0.5, 0.0, 1.0);
  float nw = aRoadCorner.x;
  float ne = aRoadCorner.y;
  float se = aRoadCorner.z;
  float sw = aRoadCorner.w;
  float ox;
  if (aRoadDiag < 0.5) {
    ox = u >= v ? nw + u * (ne - nw) + v * (se - ne) : nw + v * (sw - nw) + u * (se - sw);
  } else {
    ox = u + v <= 1.0 ? nw + u * (ne - nw) + v * (sw - nw) : sw + u * (se - sw) + (1.0 - v) * (ne - se);
  }
  // road-bridge: only the upper deck follows the slope, columns and lower deck stay straight.
  if (uRoadDeckSplit <= 0.0 || position.y >= uRoadDeckSplit) transformed.y += ox;
}`);
      shader.uniforms.uRoadDeckSplit = { value: 0 };
      // 0.142: asphalt catches the warm Zlín street lamp pools.
      glowCompile(shader, this.glow.uniforms, 0.42, 0.022);
    };
    material.customProgramCacheKey = () => "cityline-road-tile";
    const kinds: RoadTileKind[] = ["straight", "bend", "intersection", "crossroad", "end", "bridge", ...PLAZA_KINDS];
    for (const kind of kinds) {
      const geo = externalRoadTile(kind);
      if (!geo) continue;
      const mat = material.clone();
      mat.onBeforeCompile = material.onBeforeCompile;
      mat.customProgramCacheKey = material.customProgramCacheKey;
      if (kind === "bridge") {
        const split = KENNEY_BRIDGE_DECK_SPLIT;
        mat.onBeforeCompile = (shader, renderer) => {
          material.onBeforeCompile(shader, renderer);
          shader.uniforms.uRoadDeckSplit = { value: split };
        };
        // Own program: a shared program would share the uniform and could switch ramps off on the other tiles.
        mat.customProgramCacheKey = () => "cityline-road-tile-bridge";
      }
      // Squares are rare: no city needs thousands of the same piece
      const room = kind.startsWith("platz") ? 4096 : CAP;
      const instances = new THREE.InstancedMesh(geo, mat, room);
      instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
      const ramp = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      geo.setAttribute("aRoadCorner", ramp);
      const diag = new THREE.InstancedBufferAttribute(new Float32Array(room), 1);
      geo.setAttribute("aRoadDiag", diag);
      instances.count = 0;
      instances.frustumCulled = false;
      instances.receiveShadow = true;
      this.roadTiles.set(kind, instances);
      this.roadTileSlots.set(kind, 0);
      this.roadTileRamps.set(kind, ramp);
      this.roadTileDiags.set(kind, diag);
      this.scene.add(instances);
    }
    const pillarGeo = externalRoadTile("pillar");
    if (pillarGeo) {
      const pillarMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
      const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, CAP * 4);
      pillars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4 * 3), 3);
      pillars.count = 0;
      pillars.frustumCulled = false;
      this.roadTiles.set("pillar", pillars);
      this.roadTileSlots.set("pillar", 0);
      this.scene.add(pillars);
    }
    this.roadTilesReady = this.roadTiles.has("straight");
    this.staticStamp = "";
  }

  /** Place one landscape rock (Kenney Nature / procedural fallback). `rubble` prefers small pieces. */

  /** 0.199.1: land decorations only where the exact spot is dry land, not on a smoothed coast corner in the water. */
  private isDryLandDecor(city: CityState, wx: number, wz: number): boolean {
    const cx = Math.floor(wx / CELL_SIZE + city.width / 2);
    const cy = Math.floor(wz / CELL_SIZE + city.height / 2);
    if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) return false;
    const index = cy * city.width + cx;
    if (isWater(city, index)) return false;
    if (cityGroundY(city, wx, wz) <= BOAT_SEA_Y + 0.18) return false;
    const centerX = (cx + 0.5 - city.width / 2) * CELL_SIZE;
    const centerZ = (cy + 0.5 - city.height / 2) * CELL_SIZE;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        if (!isWater(city, ny * city.width + nx)) continue;
        const toward = (wx - centerX) * dx + (wz - centerZ) * dy;
        const limit = dx !== 0 && dy !== 0 ? 1.4 : 2.4;
        if (toward > limit) return false;
      }
    }
    return true;
  }

  private placeRock(
    cellX: number,
    cellY: number,
    wx: number,
    wz: number,
    city: CityState,
    biome: string,
    tint: number,
    rubble: boolean,
  ): void {
    const pick = scatter(cellX + 13, cellY + 17);
    const key = rubble
      ? `rock${6 + (pick % 4)}`
      : biome === "alpine"
        ? `rock${3 + (pick % 3)}`
        : `rock${pick % 6}`;
    const mesh = this.rockMeshes.get(key) ?? this.rockMeshes.get("rock0");
    const slot = this.rockSlots.get(key) ?? this.rockSlots.get("rock0") ?? 0;
    if (!mesh) return;
    growInstances(mesh, slot);
    const s = rubble ? 0.85 + (pick % 4) * 0.18 : 1.05 + (pick % 5) * 0.22;
    if (!this.isDryLandDecor(city, wx, wz)) return;
    this.put(mesh, slot, wx, cityGroundY(city, wx, wz), wz, s, s, s, (pick % 7) * 0.55, tint);
    this.rockSlots.set(key, slot + 1);
  }

  private async installFleet(): Promise<void> {
    await loadFleet();
    for (const model of fleetModels()) {
      // Verbeulte Fassungen (`…:unfall`) stehen nur einzeln an Unfallstellen
      if (this.fleetMeshes.has(model.key) || model.key.includes(":")) continue;
      const parts: { mesh: THREE.InstancedMesh; tinted: boolean }[] = [];
      for (const [geometry, tinted] of [[model.body, false], [model.paint, true]] as const) {
        if (!geometry) continue;
        const instances = new THREE.InstancedMesh(geometry, model.material, 80);
        instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
        instances.count = 0;
        instances.visible = false;
        instances.frustumCulled = false;
        instances.receiveShadow = true;
        this.scene.add(instances);
        parts.push({ mesh: instances, tinted });
      }
      let wheels: THREE.InstancedMesh | null = null;
      if (model.wheels) {
        wheels = new THREE.InstancedMesh(model.wheels, wheelSpinMaterial(model.material), 80);
        wheels.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
        model.wheels.setAttribute("aSpin", new THREE.InstancedBufferAttribute(new Float32Array(80), 1));
        wheels.count = 0;
        wheels.visible = false;
        wheels.frustumCulled = false;
        wheels.receiveShadow = true;
        this.scene.add(wheels);
      }
      this.fleetMeshes.set(model.key, { parts, wheels, radius: model.wheelRadius || 0.38, count: 0, size: model.size });
    }
  }

  /** Setzt ein Auto in den Fuhrpark; false, solange dessen Modell noch nicht geladen ist. */
  /** Nose up or down on a slope (`lean` = sine of the angle), after `put` has turned it. */
  private leanInto(mesh: THREE.InstancedMesh, slot: number, lean: number): void {
    if (Math.abs(lean) < 0.004) return;
    const m = mesh.instanceMatrix.array;
    const o = slot * 16;
    const s = m[o + 8]!;
    const c = m[o + 10]!;
    const flat = Math.sqrt(1 - lean * lean);
    m[o + 4] = -s * lean; m[o + 5] = flat; m[o + 6] = -c * lean;
    m[o + 8] = s * flat; m[o + 9] = lean; m[o + 10] = c * flat;
  }

  private putFleet(walker: Walker, x: number, y: number, z: number, rotY: number, lean = 0): boolean {
    const entry = this.fleetMeshes.get(fleetKeyFor(walker));
    if (!entry || entry.count >= 80) return false;
    for (const part of entry.parts) {
      this.put(part.mesh, entry.count, x, y, z, 1, 1, 1, rotY, part.tinted ? walker.color : 0xffffff);
      this.leanInto(part.mesh, entry.count, lean);
    }
    if (entry.wheels) {
      this.put(entry.wheels, entry.count, x, y, z, 1, 1, 1, rotY, 0xffffff);
      this.leanInto(entry.wheels, entry.count, lean);
      const spin = entry.wheels.geometry.getAttribute("aSpin") as THREE.InstancedBufferAttribute | undefined;
      spin?.setX(entry.count, walker.wheelSpin ?? 0);
    }
    entry.count += 1;
    return true;
  }

  /** Once the figures are built: one InstancedMesh per frame and look. */
  private async installExternalModels(): Promise<void> {
    await loadExternalModels();
    if (externalPeopleReady() && !this.externalPeople) {
      const personMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 });
      const cap = Math.max(32, Math.ceil(192 / PERSON_VARIANT_COUNT) + 8);
      for (const pose of externalPersonPoseKeys()) {
        for (let variant = 0; variant < PERSON_VARIANT_COUNT; variant += 1) {
          const geo = externalPersonGeometry(pose, variant);
          if (!geo) continue;
          const key = `${pose}:${variant}`;
          const instances = new THREE.InstancedMesh(geo, personMat, cap);
          instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
          instances.count = 0;
          instances.frustumCulled = false;
          instances.visible = false;
          this.peopleByKey.set(key, instances);
          this.peopleSlot.set(key, 0);
          this.scene.add(instances);
        }
      }
      this.externalPeople = this.peopleByKey.size > 0;
      this.backyardLife.refreshExternalModels();
      this.lumber.refreshExternalModels();
      this.farmWorkers.refreshExternalModels();
    }
    this.staticStamp = "";
  }

  /** Grow freshly built models in place (no full grid rebuild per frame). */
  private animateBirths(): void {
    const touched = new Set<THREE.InstancedMesh>();
    const now = performance.now();
    const sites: Site[] = [];
    let ready = false;
    for (const [cell, one] of this.rising) {
      const t = (now - one.at) / SITE_MS;
      if (t >= 1) {
        this.rising.delete(cell);
        this.births.delete(cell);
        this.shadowAt.dirty = ready = true;
        continue;
      }
      const entry = this.birthSlots.find((slot) => slot.cell === cell);
      if (!entry) continue;
      entry.mesh.geometry.boundingBox ?? entry.mesh.geometry.computeBoundingBox();
      const box = entry.mesh.geometry.boundingBox!;
      const [w, d, h] = [Math.min(9.4, (box.max.x - box.min.x) * entry.base), Math.min(9.4, (box.max.z - box.min.z) * entry.base), box.max.y * entry.base];
      sites.push({ x: entry.x, y: entry.y, z: entry.z, rotY: entry.rotY, w, d, h, t });
      const floor = siteFloor(t);
      if (floor === one.floor) continue;
      one.floor = floor;
      this.shadowAt.dirty = true;
      this.buildFx.spawnBuild(entry.x, entry.y, entry.z, 3.4);
    }
    this.sites.show(sites);
    if (ready) this.rebuildBuildingOutlines();
    this.birthSlots = this.birthSlots.filter((entry) => {
      const scale = this.birthScale(entry.cell) * entry.base;
      this.put(entry.mesh, entry.slot, entry.x, entry.y, entry.z, scale, scale * this.riseOf(entry.cell), scale, entry.rotY, entry.color);
      touched.add(entry.mesh);
      return this.births.has(entry.cell);
    });
    for (const mesh of touched) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Während eines Terrain-Pinselstrichs: Objekte nicht bei jedem Schritt neu aufbauen. */
  holdTerrainObjects = false;
  private builtTerrainRev = 0;

  private staticSignature(city: CityState, overlays: Overlays): string {
    if (!this.holdTerrainObjects) this.builtTerrainRev = city.terrainDeltas?.rev ?? 0;
    // Revision already moves on every apply; hashing 9×16 384 cells was several ms per click.
    const posts = layerHash(city.posts);
    const fests = (city.progress?.fests ?? []).flatMap((fest) => festCells(city, fest));
    // No trees and grass through a party or through skate ramps
    const ramps = streetCells(city);
    this.clearing = new Set([...fests, ...ramps, ...clearedCells(city)]);
    const con = city.progress?.construction;
    const conSig = con ? `${con.totalCompleted}:${con.jobs.map((j) => `${j.houseCell}-${j.upgrade}-${j.status}-${constructionJobPhase(j)}`).join(",")}` : "";
    const rotMap = city.progress?.buildingRot;
    let rotSig = "";
    if (rotMap) {
      const rotKeys = Object.keys(rotMap);
      if (rotKeys.length > 0) {
        rotKeys.sort((a, b) => Number(a) - Number(b));
        rotSig = rotKeys.map((k) => `${k}:${rotMap[Number(k)]}`).join(",");
      }
    }
    const looks = city.progress?.looks;
    if (looks) rotSig += JSON.stringify(looks);
    return `${city.revision}:${posts}:${overlays.zones ? 1 : 0}${overlays.power ? 1 : 0}${overlays.water ? 1 : 0}${overlays.mood ? 1 : 0}${overlays.services ? 1 : 0}${overlays.logistics ? 1 : 0}0:${this.nightLit ? 1 : 0}:${this.decorations ? 1 : 0}:${this.quality.level}:${city.width}:${conSig}:${rotSig}:td${this.builtTerrainRev}:${fests.join()}:${ramps.join()}`;
  }

  /** How much of a building in its scaffold stands already. */
  private riseOf(cell: number): number {
    const one = cell >= 0 && this.rising.size > 0 ? this.rising.get(cell) : undefined;
    return one ? siteHeight((performance.now() - one.at) / SITE_MS) : 1;
  }

  private birthScale(index: number): number {
    const born = this.births.get(index);
    if (born === undefined || this.rising.has(index)) return 1;
    const t = (performance.now() - born) / 380;
    if (t < 0) return 0.03;
    if (t >= 1) {
      this.births.delete(index);
      return 1;
    }
    // Crisp tactile overshoot-and-settle pop (0.18 -> 1.07 -> 1.0)
    const p = Math.min(1, Math.max(0, t));
    const u = 1 - (1 - p) ** 3;
    const bounce = Math.sin(p * Math.PI) * 0.09 * (1 - p * 0.35);
    return 0.18 + u * 0.82 + bounce;
  }

  /** 0.205: Incrementally rebuild only the 1-4 touched 8x8-tile terrain chunks. */
  rebuildTerrainChunks(city: CityState, chunks: readonly number[]): void {
    withStillTerrain(city, () => this.terrainChunks.rebuildChunks(city, chunks));
  }

  private funpark!: FunparkLayer;
  readonly skateparks = new SkateparkLayer();
  readonly piers = new PierLayer();
  readonly runEdit = new RunEditLayer();

  /** Free ramps while somebody builds; null shows the saved ones again. */
  showStreetDraft(city: CityState, pieces: readonly SkatePiece[] | null, hand: SkatePiece | null, blocked = false): void {
    if (this.skateparks.holdStreet(city, pieces, hand, blocked)) this.renderer.shadowMap.needsUpdate = true;
    this.boatRoutes.draftStreet(city, pieces);
  }

  /** The park as it would look after saving; null shows the saved one again. */
  showSkateDraft(city: CityState, cell: number, pieces: readonly SkatePiece[] | null, ext?: SkateExt): void {
    if (this.skateparks.hold(city, cell, pieces, ext)) this.renderer.shadowMap.needsUpdate = true;
  }

  /** While a slider of the snow park panel moves: show the piece that way. Null shows it as built. */
  previewFunpark(city: CityState, cell: number, tune: FunparkTune | null): void {
    if (this.funpark.hold(city, cell, tune)) this.renderer.shadowMap.needsUpdate = true;
  }

  /** 0.205: Update or hide the live 3D terrain brush ring preview. */
  setTerrainBrush(city: CityState | null, wx = 0, wz = 0, radiusTiles = 1.5, mode: TerrainBrushMode = "raise"): void {
    if (!city) this.brushPreview.hide();
    else this.brushPreview.update(city, wx, wz, radiusTiles, mode);
  }

  private readonly greenery = new GreeneryMemory();

  private islandGen = "";
  private rebuildGround(city: CityState): void {
    const hash = layerHash(city.terrain);
    const stamp = `${hash}:${genKey(city.gen)}:${occupancyStamp(city)}`;
    if (stamp === this.groundStamp) {
      this.terrainChunks.syncDeltas(city);
      return;
    }
    this.groundStamp = stamp;
    const island = `${hash}:${genKey(city.gen)}`;
    const sameIsland = island === this.islandStamp;
    this.islandStamp = island;
    // A road or house only levels its own surroundings: keep every other part of the island
    // Filled up or dug away: the coast is looked at again, but only the chunks that moved are built
    const gen = genKey(city.gen);
    if (sameIsland) this.terrainChunks.rebuildChanged(city);
    else if (gen === this.islandGen) this.terrainChunks.rebuildChanged(city, false);
    else this.terrainChunks.rebuildAll(city);
    this.islandGen = gen;
    const lines = plotLines(city, this.terrainChunks.grid!, sameIsland ? this.plot.geometry : null);
    if (lines !== this.plot.geometry) {
      this.plot.geometry.dispose();
      this.plot.geometry = lines;
    }
    if (!sameIsland || !this.landMap) {
      this.landMap?.dispose();
      this.landMap = occupancyTexture(city);
    }
    this.seaMaterial.uniforms.uLand.value = this.landMap;
    this.seaMaterial.uniforms.uMapHalf.value = (city.width * CELL_SIZE) / 2;
    this.seaMaterial.uniforms.uMapExtent.value = city.width * CELL_SIZE;
  }

  private beginStaticCell(index: number): void {
    this.oldStaticOps = this.staticPartial ? this.staticCellOps[index] : undefined;
    this.oldOpUsed = this.oldStaticOps ? new Uint8Array(this.oldStaticOps.length) : new Uint8Array(0);
    if (this.staticPartial) {
      if (this.greenery.remembered(index) && !this.clearing.has(index)) {
        // An untouched meadow keeps its plants and its notes
        this.oldStaticOps = undefined;
        this.paintCell = -1;
        this.farmMark = this.farmSpots.length;
        return;
      }
      this.takePlantsAway(index);
    }
    this.paintCell = index;
    this.staticCellOps[index] = [];
    this.farmMark = this.farmSpots.length;
    this.yardMark = this.backyardSpots.length;
    this.wheelMark = this.wheelCells.length;
  }

  /** Under the moving brush: these plants vanish at once, the rest of the picture follows after the stroke. */
  clearPlants(cells: readonly number[]): void {
    const touched = new Set<THREE.InstancedMesh>();
    for (const index of cells) {
      for (const item of this.greenery.standing(index) ?? []) {
        if (item.lastSlot < 0) continue;
        this.hideInstance(item.mesh, item.lastSlot);
        touched.add(item.mesh);
      }
    }
    for (const mesh of touched) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private takePlantsAway(index: number): void {
    const plants = this.greenery.standing(index);
    if (!plants) return;
    if (this.staticPartial) for (const item of plants) if (item.lastSlot >= 0) this.hideInstance(item.mesh, item.lastSlot);
    this.greenery.stands(index, undefined);
  }

  /** Everything besides the map layers that gives a single cell another look: ramps, parties, turned or redesigned houses, building sites, reshaped ground. */
  private cellNotes = new Map<number, string>();
  private paintedDeltas: (Record<string, number> | undefined)[] = [];
  private paintedDeltaRev = -1;
  private cellsThatLookNew(city: CityState): number[] {
    const notes = new Map<number, string>();
    const add = (cell: number, text: string): void => void notes.set(cell, `${notes.get(cell) ?? ""}${text};`);
    for (const cell of this.clearing) add(cell, "c");
    const progress = city.progress;
    for (const key in progress?.looks ?? {}) add(Number(key), JSON.stringify(progress!.looks![Number(key)]));
    for (const key in progress?.buildingRot ?? {}) add(Number(key), `r${progress!.buildingRot![Number(key)]}`);
    for (const key in progress?.construction?.upgrades ?? {}) add(Number(key), `u${progress!.construction!.upgrades[Number(key)]!.join()}`);
    for (const job of progress?.construction?.jobs ?? []) add(job.houseCell, `j${job.upgrade}${job.status}${constructionJobPhase(job)}`);
    const cells = changedEntries(this.cellNotes, notes);
    this.cellNotes = notes;
    if (this.paintedDeltaRev !== this.builtTerrainRev) {
      this.paintedDeltaRev = this.builtTerrainRev;
      const d = city.terrainDeltas;
      const now = [d?.h, d?.m, d?.s].map((map) => (map ? { ...map } : undefined)) as (Record<string, number> | undefined)[];
      for (const cell of reshapedCells(city, this.paintedDeltas, now)) cells.push(cell);
      this.paintedDeltas = now;
    }
    return cells;
  }

  private endStaticCell(index: number): void {
    if (this.paintCell !== index) return;
    this.hideUnusedOldOps();
    this.oldStaticOps = undefined;
    this.staticCellExtra[index] = {
      farm: this.farmSpots.slice(this.farmMark),
      yard: this.backyardSpots.slice(this.yardMark),
      wheel: this.wheelCells.slice(this.wheelMark),
    };
    this.paintCell = -1;
    this.lastPaintedCells += 1;
  }

  private remapStaticSlot(mesh: THREE.InstancedMesh, fallback: number): number {
    if (!this.staticPartial || this.replayingStatic) return fallback;
    if (this.oldStaticOps) {
      for (let i = 0; i < this.oldStaticOps.length; i += 1) {
        if (this.oldOpUsed[i]) continue;
        const op = this.oldStaticOps[i]!;
        const found = this.meshOfStaticOp(op);
        if (found !== mesh || op.slot === undefined) continue;
        this.oldOpUsed[i] = 1;
        this.staticTouched.add(mesh);
        return op.slot;
      }
    }
    const slot = mesh.count;
    growInstances(mesh, slot);
    mesh.count = slot + 1;
    this.staticTouched.add(mesh);
    return slot;
  }

  private meshOfStaticOp(op: StaticCellOp): THREE.InstancedMesh | undefined {
    if (op.t === "put" || op.t === "euler") return op.mesh;
    if (op.t === "road") return this.roadTiles.get(op.choice.kind);
    return this.models.get(op.key);
  }

  private hideInstance(mesh: THREE.InstancedMesh, slot: number): void {
    const m = mesh.instanceMatrix.array as Float32Array;
    const o = slot * 16;
    if (o + 15 >= m.length) return;
    // All three axes: of a turned piece the diagonal alone leaves a flat print on the ground
    m.fill(0, o, o + 12);
    this.staticTouched.add(mesh);
  }

  private hideUnusedOldOps(): void {
    if (!this.oldStaticOps) return;
    for (let i = 0; i < this.oldStaticOps.length; i += 1) {
      if (this.oldOpUsed[i]) continue;
      const op = this.oldStaticOps[i]!;
      const mesh = this.meshOfStaticOp(op);
      if (!mesh || op.slot === undefined) continue;
      this.hideInstance(mesh, op.slot);
    }
  }

  private flushStaticTouched(): void {
    for (const mesh of this.staticTouched) {
      mesh.visible = mesh.count > 0;
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
    }
    for (const [kind, tile] of this.roadTiles) {
      if (!this.staticTouched.has(tile)) continue;
      const ramp = this.roadTileRamps.get(kind);
      if (ramp) ramp.needsUpdate = true;
      const diag = this.roadTileDiags.get(kind);
      if (diag) diag.needsUpdate = true;
    }
    for (const key of this.lookedKeys) if (this.staticTouched.has(this.models.get(key)!)) this.models.get(key)!.computeBoundingSphere();
    this.staticTouched.clear();
  }

  private takeMappedSlot(mesh: THREE.InstancedMesh): number {
    for (const [key, inst] of this.treeMeshes) {
      if (inst === mesh) {
        const slot = this.treeSlots.get(key) ?? 0;
        this.treeSlots.set(key, slot + 1);
        return slot;
      }
    }
    for (const [key, inst] of this.rockMeshes) {
      if (inst === mesh) {
        const slot = this.rockSlots.get(key) ?? 0;
        this.rockSlots.set(key, slot + 1);
        return slot;
      }
    }
    for (const [key, inst] of this.models) {
      if (inst === mesh) {
        const slot = this.modelSlot.get(key) ?? 0;
        this.modelSlot.set(key, slot + 1);
        return slot;
      }
    }
    return mesh.count;
  }

  private replayStaticCell(index: number, nextSlot: (mesh: THREE.InstancedMesh) => number): boolean {
    if (!this.skipStatic[index] || !this.staticCellOps[index]) return false;
    this.replayingStatic = true;
    const ops = this.staticCellOps[index]!;
    if (ops.length > 0) {
      for (const op of ops) {
        if (op.t === "put") {
          const slot = nextSlot(op.mesh);
          growInstances(op.mesh, slot);
          this.put(op.mesh, slot, op.x, op.y, op.z, op.sx, op.sy, op.sz, op.rotY, op.color);
        } else if (op.t === "euler") {
          const slot = nextSlot(op.mesh);
          growInstances(op.mesh, slot);
          this.putEuler(op.mesh, slot, op.x, op.y, op.z, op.sx, op.sy, op.sz, op.rx, op.ry, op.rz, op.color);
        } else if (op.t === "road") {
          this.putRoadTile(op.choice, op.x, op.bottomY, op.z, op.deform);
        } else {
          this.placeModel(op.key, op.x, op.z, op.color, op.cell, op.y, op.rotY);
        }
      }
    } else {
      const kept = this.greenery.remembered(index);
      if (kept) {
        for (const item of kept) {
          const slot = nextSlot(item.mesh);
          growInstances(item.mesh, slot);
          item.copyTo(slot);
        }
      }
    }
    const extra = this.staticCellExtra[index];
    if (extra) {
      this.farmSpots.push(...extra.farm);
      this.backyardSpots.push(...extra.yard);
      this.wheelCells.push(...extra.wheel);
    }
    this.replayingStatic = false;
    return true;
  }

  /** Upload only the live and changed instances; empty-to-empty meshes upload nothing. */
  private *wheelMeshes(): Iterable<THREE.Mesh> {
    for (const { wheels } of this.fleetMeshes.values()) if (wheels) yield wheels;
  }

  private finish(mesh: THREE.InstancedMesh, count: number): void {
    mesh.visible = count > 0;
    finishInstances(mesh, count);
  }
}

/** Converting 0xRRGGBB to the light colour space is slow and the same few hundred tints come back all the time. */
const LINEAR = new Map<number, THREE.Color>();
function linearColor(hex: number): THREE.Color {
  let color = LINEAR.get(hex);
  if (!color) {
    if (LINEAR.size > 4096) LINEAR.clear();
    LINEAR.set(hex, (color = new THREE.Color(hex)));
  }
  return color;
}

const OWN_RULES = new Set(["tierpark", "tierparkSmall", "seaworld", "skatepark"]);

/** Colour of the distance on a clear day, matches the sky at the horizon. */
const DAY_HAZE = new THREE.Color(0xc4e2f4);
const ROAD_TOP = 0.2;
const SPAN_TOP = 3.05;
/** Procedural road slabs: asphalt centre gy+0.11, height 0.12 → top gy+0.17. */
const ROAD_SURFACE = 0.17;
/** Utility poles: sideways offset from the cell centre onto the sidewalk, and pole height above the surface. */
const UTILITY_SIDE = 3.6;
const UTILITY_ROAD_VERGE = 4.72;
const UTILITY_POLE_HEIGHT = 4.95;
const WIRE_AXIS = new THREE.Vector3(0, 0, 1);
/** Kenney tile bottom sits this far above the cell height so its asphalt top is at gy+0.17 (no z-fighting with the terrain). */
const ROAD_TILE_LIFT = ROAD_SURFACE - KENNEY_ROAD_SURFACE;
/** Procedural bridge deck box: centre = crest, height 0.16 → top crest+0.08. */
const BRIDGE_DECK_TOP = 0.08;
/** Bottom of bridge pillars (below the water plane at −0.14). */
const PILLAR_BOTTOM = -1.6;

function bridgeCrest(city: CityState, index: number): number {
  if (!isBridge(city, index)) return ROAD_TOP;
  return touchesLand(city, index) ? 1.45 : SPAN_TOP;
}

/**
 * 0.203: Terrain-conforming overlay quad batch.
 * Every cell quad interpolates the four exact terrain corner heights (vertexHeight) with a minimal lift,
 * so utility/zone/data overlays hug hills and slopes cleanly in Walk/First-Person mode without floating slabs.
 */
class TerrainOverlayMesh {
  readonly mesh: THREE.Mesh;
  private readonly geom: THREE.BufferGeometry;
  private pos: Float32Array;
  private col: Float32Array;
  private count = 0;
  private cap: number;
  private readonly colorTmp = new THREE.Color();

  constructor(opacity: number, renderOrder: number, initialCap = 2048) {
    this.cap = initialCap;
    this.pos = new Float32Array(initialCap * 18);
    this.col = new Float32Array(initialCap * 18);
    this.geom = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    const colAttr = new THREE.BufferAttribute(this.col, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geom.setAttribute("position", posAttr);
    this.geom.setAttribute("color", colAttr);
    this.geom.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(this.geom, mat);
    this.mesh.renderOrder = renderOrder;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  reset(): void {
    this.count = 0;
  }

  private grow(need: number): void {
    let next = this.cap;
    while (next < need) next *= 2;
    const nPos = new Float32Array(next * 18);
    const nCol = new Float32Array(next * 18);
    nPos.set(this.pos);
    nCol.set(this.col);
    this.pos = nPos;
    this.col = nCol;
    this.cap = next;
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    const colAttr = new THREE.BufferAttribute(this.col, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geom.setAttribute("position", posAttr);
    this.geom.setAttribute("color", colAttr);
  }

  addCell(city: CityState, index: number, insetFrac: number, yLift: number, hex: number): void {
    if (this.count >= this.cap) this.grow(this.count + 1);
    const { x, y } = cellCoords(city, index);
    const world = cellToWorld(city, x, y);
    const h00 = vertexHeight(city, x, y);
    const h10 = vertexHeight(city, x + 1, y);
    const h11 = vertexHeight(city, x + 1, y + 1);
    const h01 = vertexHeight(city, x, y + 1);
    const half = CELL_SIZE * 0.5 * insetFrac;
    const m = (1 - insetFrac) * 0.5;
    const hi = (u: number, v: number) =>
      (h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h11 * u * v + h01 * (1 - u) * v) + yLift;
    const x0 = world.x - half;
    const x1 = world.x + half;
    const z0 = world.z - half;
    const z1 = world.z + half;
    const y00 = hi(m, m);
    const y10 = hi(1 - m, m);
    const y11 = hi(1 - m, 1 - m);
    const y01 = hi(m, 1 - m);
    const o = this.count * 18;
    const p = this.pos;
    // Tri 1: (00, 01, 11) — CCW facing +Y
    p[o + 0] = x0; p[o + 1] = y00; p[o + 2] = z0;
    p[o + 3] = x0; p[o + 4] = y01; p[o + 5] = z1;
    p[o + 6] = x1; p[o + 7] = y11; p[o + 8] = z1;
    // Tri 2: (00, 11, 10) — CCW facing +Y
    p[o + 9] = x0; p[o + 10] = y00; p[o + 11] = z0;
    p[o + 12] = x1; p[o + 13] = y11; p[o + 14] = z1;
    p[o + 15] = x1; p[o + 16] = y10; p[o + 17] = z0;
    this.colorTmp.setHex(hex);
    const r = this.colorTmp.r;
    const g = this.colorTmp.g;
    const b = this.colorTmp.b;
    const c = this.col;
    for (let v = 0; v < 6; v += 1) {
      c[o + v * 3 + 0] = r;
      c[o + v * 3 + 1] = g;
      c[o + v * 3 + 2] = b;
    }
    this.count += 1;
  }

  commit(): void {
    this.geom.setDrawRange(0, this.count * 6);
    this.mesh.visible = this.count > 0;
    if (this.count > 0) {
      (this.geom.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      (this.geom.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

const ghostSize = new THREE.Vector3(1, 1, 1);

/** Match a pad to the ground mesh: average corner height plus pitch/roll along the slope. */
function cellSurface(city: CityState, index: number): { elev: number; rx: number; rz: number } {
  const { x, y } = cellCoords(city, index);
  const w = cellToWorld(city, x, y);
  const half = CELL_SIZE * 0.5;
  const h0 = sampleLiveTerrainHeight(city, w.x - half, w.z - half);
  const h1 = sampleLiveTerrainHeight(city, w.x + half, w.z - half);
  const h2 = sampleLiveTerrainHeight(city, w.x + half, w.z + half);
  const h3 = sampleLiveTerrainHeight(city, w.x - half, w.z + half);
  const elev = (h0 + h1 + h2 + h3) * 0.25;
  const dHx = ((h1 - h0) + (h2 - h3)) * 0.5;
  const dHz = ((h3 - h0) + (h2 - h1)) * 0.5;
  return {
    elev,
    rx: Math.atan2(dHz, CELL_SIZE),
    rz: -Math.atan2(dHx, CELL_SIZE),
  };
}

/** Ghost deck height for a road-over-water preview cell: ramp next to land, span over open water. */
function previewDeckHeight(city: CityState, index: number, stroke: number[], decks: boolean[]): number {
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  for (const dir of DIRS) {
    const next = neighborIndex(city, x, y, dir.dx, dir.dy);
    if (next === null) continue;
    if (isRoad(city, next) && !isBridge(city, next)) return 1.45 + 0.16;
    const slot = stroke.indexOf(next);
    if (slot >= 0 && decks[slot] !== true) return 1.45 + 0.16;
  }
  return SPAN_TOP + 0.16;
}

function touchesLand(city: CityState, index: number): boolean {
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  for (const dir of DIRS) {
    const next = neighborIndex(city, x, y, dir.dx, dir.dy);
    if (next !== null && isRoad(city, next) && !isBridge(city, next)) return true;
  }
  return false;
}

function neighborIndex(city: CityState, x: number, y: number, dx: number, dy: number): number | null {
  const nx = x + dx;
  const ny = y + dy;
  if (!inBounds(city, nx, ny)) return null;
  return ny * city.width + nx;
}


/** Shared 256×256 Parkschild enamel badge base (dark park-green plaque, signal outer ring, warm cream inner rim). */
function parkschildPlaque(outerRing: string): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { canvas, ctx: null };
  ctx.clearRect(0, 0, 256, 256);
  // Subtle grounded drop shadow
  ctx.save();
  ctx.fillStyle = "rgba(10, 18, 14, 0.34)";
  ctx.beginPath();
  ctx.arc(128, 134, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Signal outer ring
  ctx.fillStyle = outerRing;
  ctx.beginPath();
  ctx.arc(128, 126, 112, 0, Math.PI * 2);
  ctx.fill();
  // Dark park-green enamel core
  ctx.fillStyle = "#16261f";
  ctx.beginPath();
  ctx.arc(128, 126, 98, 0, Math.PI * 2);
  ctx.fill();
  // Crisp warm-cream Parkschild inner rim
  ctx.strokeStyle = "#f4e8cf";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 126, 89, 0, Math.PI * 2);
  ctx.stroke();
  return { canvas, ctx };
}

function drawBriefcase(ctx: CanvasRenderingContext2D, fill: string, detail: string): void {
  ctx.save();
  // Handle arch
  ctx.strokeStyle = fill;
  ctx.lineWidth = 13;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.roundRect(102, 74, 52, 26, 8);
  ctx.stroke();
  // Main case body
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(68, 94, 120, 82, 14);
  ctx.fill();
  // Top flap seam
  ctx.strokeStyle = detail;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(72, 126);
  ctx.lineTo(184, 126);
  ctx.stroke();
  // Center clasp
  ctx.fillStyle = detail;
  ctx.beginPath();
  ctx.roundRect(117, 117, 22, 19, 5);
  ctx.fill();
  ctx.restore();
}

function drawSlash(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.save();
  ctx.lineCap = "round";
  // Dark cutout halo for instant contrast
  ctx.strokeStyle = "#16261f";
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(74, 180);
  ctx.lineTo(182, 72);
  ctx.stroke();
  // Signal diagonal slash
  ctx.strokeStyle = color;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(74, 180);
  ctx.lineTo(182, 72);
  ctx.stroke();
  ctx.restore();
}

function finishBadgeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  return texture;
}

/** 0.164: Unemployment badge — Parkschild enamel emblem with crossed-out briefcase (instant jobless signal). */
function personBadge(): THREE.CanvasTexture {
  const { canvas, ctx } = parkschildPlaque("#dc4f3d");
  if (!ctx) return finishBadgeTexture(canvas);
  drawBriefcase(ctx, "#f7eedb", "#16261f");
  drawSlash(ctx, "#e65341");
  return finishBadgeTexture(canvas);
}

/** 0.164: Open workplace badge — Parkschild enamel emblem with gold briefcase + hiring plus pill. */
function jobBadge(): THREE.CanvasTexture {
  const { canvas, ctx } = parkschildPlaque("#eab74d");
  if (!ctx) return finishBadgeTexture(canvas);
  drawBriefcase(ctx, "#f2c45a", "#16261f");
  // Crisp hiring "+" pill top-right
  ctx.fillStyle = "#16261f";
  ctx.beginPath();
  ctx.arc(178, 80, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#52c97a";
  ctx.beginPath();
  ctx.arc(178, 80, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#102117";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(168, 80);
  ctx.lineTo(188, 80);
  ctx.moveTo(178, 70);
  ctx.lineTo(178, 90);
  ctx.stroke();
  return finishBadgeTexture(canvas);
}

/** 0.164: Power outage badge — Parkschild enamel emblem with gold lightning bolt & coral slash. */
function powerOutBadge(): THREE.CanvasTexture {
  const { canvas, ctx } = parkschildPlaque("#e05545");
  if (!ctx) return finishBadgeTexture(canvas);
  ctx.fillStyle = "#ffd666";
  ctx.beginPath();
  ctx.moveTo(138, 60);
  ctx.lineTo(82, 134);
  ctx.lineTo(124, 134);
  ctx.lineTo(112, 194);
  ctx.lineTo(174, 118);
  ctx.lineTo(132, 118);
  ctx.closePath();
  ctx.fill();
  drawSlash(ctx, "#e65341");
  return finishBadgeTexture(canvas);
}

/** 0.164: Water outage badge — Parkschild enamel emblem with azure droplet & coral slash. */
function waterOutBadge(): THREE.CanvasTexture {
  const { canvas, ctx } = parkschildPlaque("#4ea8de");
  if (!ctx) return finishBadgeTexture(canvas);
  ctx.fillStyle = "#6cc8f8";
  ctx.beginPath();
  ctx.moveTo(128, 60);
  ctx.bezierCurveTo(176, 114, 176, 160, 128, 190);
  ctx.bezierCurveTo(80, 160, 80, 114, 128, 60);
  ctx.fill();
  // Specular highlight inside droplet
  ctx.fillStyle = "#d9f3ff";
  ctx.beginPath();
  ctx.ellipse(112, 136, 9, 20, -0.3, 0, Math.PI * 2);
  ctx.fill();
  drawSlash(ctx, "#e65341");
  return finishBadgeTexture(canvas);
}

/** 0.164: Combined utility outage badge — Parkschild enamel emblem with split lightning + water droplet. */
function utilityBadge(): THREE.CanvasTexture {
  const { canvas, ctx } = parkschildPlaque("#eab74d");
  if (!ctx) return finishBadgeTexture(canvas);
  // Lightning left
  ctx.fillStyle = "#ffd666";
  ctx.beginPath();
  ctx.moveTo(114, 68);
  ctx.lineTo(74, 130);
  ctx.lineTo(104, 130);
  ctx.lineTo(94, 184);
  ctx.lineTo(136, 116);
  ctx.lineTo(108, 116);
  ctx.closePath();
  ctx.fill();
  // Water droplet right
  ctx.fillStyle = "#6cc8f8";
  ctx.beginPath();
  ctx.moveTo(164, 78);
  ctx.bezierCurveTo(192, 116, 192, 152, 164, 176);
  ctx.bezierCurveTo(136, 152, 136, 116, 164, 78);
  ctx.fill();
  ctx.fillStyle = "#d9f3ff";
  ctx.beginPath();
  ctx.ellipse(154, 136, 5.5, 13, -0.28, 0, Math.PI * 2);
  ctx.fill();
  return finishBadgeTexture(canvas);
}

/** 0.139: Parkschild name plate (dark sign, cream letters) floating above a teammate's pin. */
/** Name above another player's figure. */
export function nameSign(name: string): THREE.Sprite {
  const sprite = peerLabel(name);
  sprite.userData.ratio = sprite.scale.x / sprite.scale.y;
  return sprite;
}

function peerLabel(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "600 30px 'CL Text', system-ui, sans-serif";
  ctx.font = font;
  const width = Math.min(560, Math.ceil(ctx.measureText(text).width) + 36);
  canvas.width = width;
  canvas.height = 52;
  ctx.font = font;
  ctx.fillStyle = "#4a3a46";
  ctx.strokeStyle = "#f2b33d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, 48, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f3e9d2";
  ctx.textBaseline = "middle";
  ctx.fillText(text.length > 40 ? text.slice(0, 39) + "…" : text, 18, 27);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  sprite.name = "peer-label";
  sprite.renderOrder = 20;
  sprite.position.y = 15;
  sprite.scale.set((width / 52) * 2.3, 2.3, 1);
  return sprite;
}

function peerPin(color = 0xe2b15a): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.45, 10, 8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45 }),
  );
  pole.position.y = 5;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4efe4, emissive: color, emissiveIntensity: 0.35 }),
  );
  head.position.y = 11;
  group.add(pole, head);
  return group;
}

/** 0.138.1: additive halo with view-dependent falloff, so a sphere reads as a soft glow volume. */
function haloMaterial(opacity: number): THREE.ShaderMaterial {
  // Two triangles that face the camera and are shaded like the ball of light they stand for. They sit where the
  // front of the ball would be, otherwise the house in its middle would hide them.
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: opacity } },
    vertexShader: `
      varying vec2 vAt;
      varying vec3 vC;
      void main() {
        vec4 mid = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float wide = length(instanceMatrix[0].xyz);
        float high = length(instanceMatrix[1].xyz);
        vec3 toEye = normalize(-mid.xyz);
        float steep = dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, toEye);
        float tall = sqrt(high * high * (1.0 - steep * steep) + wide * wide * steep * steep);
        float front = sqrt(wide * wide * (1.0 - steep * steep) + high * high * steep * steep);
        vAt = position.xy;
        vC = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
        #endif
        mid.xyz += toEye * min(front, max(0.0, length(mid.xyz) - 1.0)) * 0.9;
        mid.xy += position.xy * vec2(wide, tall);
        gl_Position = projectionMatrix * mid;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vAt;
      varying vec3 vC;
      void main() {
        float f = 1.0 - dot(vAt, vAt);
        if (f <= 0.0) discard;
        float a = f * sqrt(f) * uOpacity;
        gl_FragColor = vec4(vC * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** 0.137: soft radial light pool (street lamps, lit plazas). */
function poolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    // 0.138.1: gaussian-like falloff, no visible rim (pools overlap smoothly).
    g.addColorStop(0, "rgba(255,255,255,0.44)");
    g.addColorStop(0.24, "rgba(255,255,255,0.28)");
    g.addColorStop(0.52, "rgba(255,255,255,0.11)");
    g.addColorStop(0.76, "rgba(255,255,255,0.025)");
    g.addColorStop(0.92, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, capacity = CAP): THREE.InstancedMesh {
  const instances = new THREE.InstancedMesh(geometry, material, capacity);
  instances.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  instances.count = 0;
  instances.frustumCulled = false;
  return instances;
}

function cornerGeometry(inner: number, outer: number, yBottom: number, yTop: number): THREE.BufferGeometry {
  const segments = 16;
  const centerX = 0.5;
  const centerZ = -0.5;
  const positions: number[] = [];
  const indices: number[] = [];
  const ring = (y: number) => {
    const base = positions.length / 3;
    for (let step = 0; step <= segments; step += 1) {
      const angle = Math.PI - (Math.PI / 2) * (step / segments);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      positions.push(centerX + cos * inner, y, centerZ + sin * inner, centerX + cos * outer, y, centerZ + sin * outer);
    }
    return base;
  };
  const top = ring(yTop);
  const bottom = ring(yBottom);
  for (let step = 0; step < segments; step += 1) {
    const above = top + step * 2;
    const below = bottom + step * 2;
    indices.push(above, above + 1, above + 2, above + 1, above + 3, above + 2);
    indices.push(below, below + 2, below + 1, below + 1, below + 2, below + 3);
    indices.push(above, below + 2, below, above, above + 2, below + 2);
    indices.push(above + 1, below + 1, below + 3, above + 1, below + 3, above + 3);
  }
  const stub = (x0: number, x1: number, z0: number, z1: number) => {
    const base = positions.length / 3;
    positions.push(x0, yBottom, z0, x1, yBottom, z0, x1, yBottom, z1, x0, yBottom, z1);
    positions.push(x0, yTop, z0, x1, yTop, z0, x1, yTop, z1, x0, yTop, z1);
    const faces = [
      [4, 5, 6, 4, 6, 7],
      [0, 2, 1, 0, 3, 2],
      [0, 4, 7, 0, 7, 3],
      [1, 6, 5, 1, 2, 6],
      [3, 7, 6, 3, 6, 2],
      [0, 1, 5, 0, 5, 4],
    ];
    for (const face of faces) indices.push(base + face[0], base + face[1], base + face[2], base + face[3], base + face[4], base + face[5]);
  };
  const reach = 0.28;
  stub(centerX - outer, centerX - inner, centerZ - reach, centerZ);
  stub(centerX, centerX + reach, centerZ + inner, centerZ + outer);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** To and fro along the water with a rest at both ends: offset from the middle and walking direction (0 = resting). */
function shoreWalk(time: number, reach: number, speed: number): { at: number; dir: number } {
  const leg = (reach * 2) / speed;
  const rest = 3.5;
  const t = time % ((leg + rest) * 2);
  if (t < leg) return { at: -reach + t * speed, dir: 1 };
  if (t < leg + rest) return { at: reach, dir: 0 };
  if (t < leg * 2 + rest) return { at: reach - (t - leg - rest) * speed, dir: -1 };
  return { at: -reach, dir: 0 };
}

function nearestRoad(city: CityState, home: number, roads: number[]): number {
  if (roads.length === 0) return home;
  const origin = cellCoords(city, home);
  let best = roads[0] ?? home;
  let bestDistance = 9999;
  for (const road of roads) {
    const spot = cellCoords(city, road);
    const distance = Math.abs(spot.x - origin.x) + Math.abs(spot.y - origin.y);
    if (distance < bestDistance) {
      best = road;
      bestDistance = distance;
    }
  }
  return best;
}

function hashCode(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash, 31) + value.charCodeAt(index);
  return Math.abs(hash);
}

const TOWEL_COLORS = [0xe24b4b, 0x3d88d8, 0xf0c12e, 0xf4efe4, 0x2f9a55, 0xe07ad0];

function occupancyTexture(city: CityState): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = (city.width * CELL_SIZE) / 2;
  const extent = city.width * CELL_SIZE;
  const land = new Uint8Array(city.width * city.height);
  for (let index = 0; index < land.length; index += 1) land[index] = isWater(city, index) ? 0 : 1;
  for (let ty = 0; ty < size; ty += 1) {
    for (let tx = 0; tx < size; tx += 1) {
      // Far from any shore (all land or all sea around) there is nothing to blend
      if (city.width === size && city.height === size && tx > 1 && ty > 1 && tx < size - 2 && ty < size - 2) {
        let sum = 0;
        for (let dy = -2; dy <= 2; dy += 1) for (let i = (ty + dy) * size + tx - 2, end = i + 5; i < end; i += 1) sum += land[i];
        if (sum === 0 || sum === 25) {
          data[(ty * size + tx) * 4] = sum ? 255 : 0;
          continue;
        }
      }
      const wx = ((tx + 0.5) / size) * extent - half;
      const wz = ((ty + 0.5) / size) * extent - half;
      const gx = wx / CELL_SIZE + city.width / 2;
      const gy = wz / CELL_SIZE + city.height / 2;
      let acc = 0;
      let weight = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const cx = Math.floor(gx + dx);
          const cy = Math.floor(gy + dy);
          const dry = inBounds(city, cx, cy) ? land[cy * city.width + cx] : 0;
          const dist = Math.hypot(gx - (cx + 0.5), gy - (cy + 0.5));
          const w = Math.exp(-dist * dist * 1.35);
          acc += dry * w;
          weight += w;
        }
      }
      data[(ty * size + tx) * 4] = Math.round((acc / Math.max(weight, 0.0001)) * 255);
    }
  }
  paintCurrents(city, data, size);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function planePose(
  city: CityState,
  cell: number,
  time: number,
  parked = false,
): { x: number; y: number; z: number; rotY: number; pitch: number; roll: number; grounded: boolean } {
  const { x, y } = cellCoords(city, cell);
  const origin = cellToWorld(city, x, y);
  const gy = cellHeight(city, x, y);
  const big = isBigAirport(city, cell);
  const lotX = origin.x;
  const lotZ = origin.z + (big ? CELL_SIZE * 0.5 : 0);
  const gearY = gy + (big ? 0.68 : 0.42);
  if (parked) {
    // Parked squarely inside the apron parking bay (zero clipping into neighboring roads)
    return big
      ? { x: lotX - 5.2, y: gearY, z: lotZ + 2.0, rotY: 0.06, pitch: 0, roll: 0, grounded: true }
      : { x: lotX - 1.1, y: gearY, z: lotZ + 0.55, rotY: 0.08, pitch: 0, roll: 0, grounded: true };
  }
  const runwayZ = lotZ + (big ? -5.4 : -2.2);
  const touchX = lotX + (big ? -11.4 : -3.4);
  const liftX = lotX + (big ? 6.2 : 1.6);
  const cycle = 26;
  const t = ((time % cycle) + cycle) % cycle;
  let px = lotX;
  let py = gearY;
  let pz = runwayZ;
  let vx = 1;
  let vz = 0;
  let pitch = 0;
  let roll = 0;
  let grounded = false;
  if (t < 7.5) {
    // High obstacle-clearing approach, descending steeply into the runway threshold
    const u = t / 7.5;
    const rem = 1 - u;
    px = touchX - rem * 96;
    // Stay well above nearby rooftops until final approach over the airfield edge
    py = gearY + Math.pow(rem, 1.35) * 54;
    vx = 1;
    pitch = u > 0.88 ? 0.09 : -0.16 * Math.min(1, rem * 1.4);
    grounded = u > 0.94;
  } else if (t < 12.0) {
    // Roll smoothly down the center of the asphalt runway and accelerate for takeoff
    const u = (t - 7.5) / 4.5;
    const accel = u * u * 0.4 + u * 0.6;
    px = touchX + accel * (liftX - touchX);
    py = gearY;
    vx = 1;
    pitch = u > 0.82 ? ((u - 0.82) / 0.18) * 0.24 : 0;
    grounded = true;
  } else if (t < 20.5) {
    // Steep, clean climb-out clearing all surrounding buildings and trees
    const u = (t - 12.0) / 8.5;
    px = liftX + u * 112;
    py = gearY + Math.pow(u, 0.92) * 56;
    vx = 1;
    pitch = Math.max(0.06, (1 - u * 0.65) * 0.34);
    grounded = false;
  } else {
    // High return circuit well above the city
    const u = (t - 20.5) / 5.5;
    px = liftX + 112 - u * (liftX + 112 - (touchX - 96));
    py = gearY + 56;
    pz = runwayZ - 26;
    vx = -1;
    roll = Math.sin(u * Math.PI) * 0.2;
  }
  return { x: px, y: py, z: pz, rotY: Math.atan2(vx, vz) - Math.PI / 2, pitch, roll, grounded };
}


function cityServiceModel(kind: number): { key: string; height: number } | null {
  if (kind === ServiceKind.Tourism) return modelForTourism();
  if (kind === ServiceKind.Parking) return modelForParking();
  if (isDeco(kind)) return { key: greenKey(kind), height: 2.6 };
  return modelForService(kind);
}

function isHubService(kind: number): boolean {
  return kind === ServiceKind.Airport || kind === ServiceKind.Harbor;
}

/** Any standing service building that takes power/water (civic, landmark, hub), not plants, lamps or zoo parts. */
function isCivicSupply(kind: number): boolean {
  return kind !== ServiceKind.None && kind !== ServiceKind.Lamp && !isPlant(kind) && kind !== ServiceKind.Battery && kind !== ServiceKind.Water && kind !== ServiceKind.TierparkPart && kind !== ServiceKind.AirportPart && kind !== ServiceKind.Skatepark && kind !== ServiceKind.SkateparkPart && kind !== ServiceKind.Seaworld && kind !== ServiceKind.SeaworldPart && !isDeco(kind) && !isOwnHome(kind);
}

/** Sprung zur Seite, Meter pro Sekunde. */
const LEAP_SPEED = 4.8;

/** Positionslampen in Bootsmaßen (siehe `boatModels.ts`): seitlich [quer, längs, hoch], Topplicht [längs, hoch]. */
const BOAT_LAMPS: Record<BoatKind, { side: readonly [number, number, number]; mast: readonly [number, number]; orb: number }> = {
  cargo: { side: [1.02, -2.0, 2.2], mast: [-2.0, 3.36], orb: 1.1 },
  ferry: { side: [0.46, 0.6, 1.72], mast: [0.36, 2.42], orb: 0.8 },
  fish: { side: [0.36, -0.42, 0.98], mast: [0.1, 1.96], orb: 0.6 },
  sail: { side: [0.3, 1.3, 0.62], mast: [0.24, 3.14], orb: 0.55 },
};

function smileyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = "#f5b83a";
  ctx.strokeStyle = "#5b4c58";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#5b4c58";
  ctx.beginPath();
  ctx.arc(22, 26, 5, 0, Math.PI * 2);
  ctx.arc(42, 26, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5b4c58";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 34, 14, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Thin lines between the plots, draped over the ground as `grid` draws it. `reuse`: lines of the same island. */
function plotLines(city: CityState, grid: CachedBaseGrid, reuse: THREE.BufferGeometry | null): THREE.BufferGeometry {
  const { cols, pointX, pointZ, vHeight } = grid;
  const landHere = (x: number, y: number) => inBounds(city, x, y) && !isWater(city, y * city.width + x);
  const plot: number[] = [];
  for (let y = 0; y < city.height; y += 1) {
    for (let x = 0; x < city.width; x += 1) {
      if (!landHere(x, y)) continue;
      const c1 = y * cols + x + 1;
      const c2 = (y + 1) * cols + x + 1;
      const c3 = (y + 1) * cols + x;
      if (landHere(x + 1, y) && landHere(x, y - 1) && landHere(x + 1, y - 1)) {
        plot.push(pointX[c1]!, vHeight[c1]! + 0.04, pointZ[c1]!, pointX[c2]!, vHeight[c2]! + 0.04, pointZ[c2]!);
      }
      if (landHere(x, y + 1) && landHere(x - 1, y) && landHere(x - 1, y + 1)) {
        plot.push(pointX[c3]!, vHeight[c3]! + 0.04, pointZ[c3]!, pointX[c2]!, vHeight[c2]! + 0.04, pointZ[c2]!);
      }
    }
  }
  // The land is the same, so are the number and order of the lines
  const old = reuse?.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (reuse && old && old.array.length === plot.length) {
    old.array.set(plot);
    old.needsUpdate = true;
    return reuse;
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.Float32BufferAttribute(plot, 3));
  return lines;
}

/** Angle that turns a model's +z side toward the first orthogonal road (Tierpark gate). */
/** Homes and shops get their wall paint in the shader (WALL_PAINTS); this only shifts the whole model a little. */
const HOUSE_TINTS = [0xffffff, 0xfffaf2, 0xfaf6ff, 0xfff6ec];
const AWNING_COLORS = [0xc85a42, 0x3a7688, 0xd89d3c, 0x4a7b58, 0xeae0c8];
const OUTLINE_KEYS = new Set([
  "cottage", "apartments", "tower", "shop", "office", "mall", "workshop", "factory", "plant",
  "power", "water", "school", "clinic", "park", "monument", "tourism", "parking", "airport", "harbor", "station",
]);

/** Extract crisp architectural edge segments above thresholdAngle, dropping tiny noisy edges. */
function extractCleanEdges(geometry: THREE.BufferGeometry, thresholdAngle: number, minLength: number): Float32Array {
  const edges = new THREE.EdgesGeometry(geometry, thresholdAngle);
  const pos = edges.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) {
    edges.dispose();
    return new Float32Array(0);
  }
  const minSq = minLength * minLength;
  const kept: number[] = [];
  for (let i = 0; i + 1 < pos.count; i += 2) {
    const x0 = pos.getX(i);
    const y0 = pos.getY(i);
    const z0 = pos.getZ(i);
    const x1 = pos.getX(i + 1);
    const y1 = pos.getY(i + 1);
    const z1 = pos.getZ(i + 1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    if (dx * dx + dy * dy + dz * dz < minSq) continue;
    kept.push(x0, y0, z0, x1, y1, z1);
  }
  edges.dispose();
  return new Float32Array(kept);
}

/** Channel-wise product of two 0xRRGGBB colours. */
/**
 * 0.138.1: a street lamp lights up when it carries power itself or stands right next to a powered
 * cell (house, line, plant). Lamps along a street in a supplied neighbourhood therefore glow without
 * an extra line; a lamp alone in the countryside stays dark. Visual only — the power sim is unchanged.
 */
export function lampHasPower(city: CityState, index: number): boolean {
  if ((city.utility[index] & POWER_BIT) !== 0) return true;
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      if ((city.utility[ny * city.width + nx] & POWER_BIT) !== 0) return true;
    }
  }
  return false;
}

function multiplyColor(a: number, b: number): number {
  const r = (((a >> 16) & 255) * ((b >> 16) & 255)) / 255;
  const g = (((a >> 8) & 255) * ((b >> 8) & 255)) / 255;
  const bl = ((a & 255) * (b & 255)) / 255;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

export function roadFacing(city: CityState, x: number, y: number): number {
  for (const dir of [{ dx: 0, dy: 1 }, { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: -1, dy: 0 }]) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(city, nx, ny) && isRoad(city, cellIndex(city, nx, ny))) return Math.atan2(dir.dx, dir.dy);
  }
  return 0;
}
