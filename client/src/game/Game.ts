import { FIND_NAMES } from "../render/seasonDecor.ts";
import { FIND_ALL_COINS, FIND_COINS, SeasonFinds } from "../walk/seasonFinds.ts";
import { SEASON_INFO, SEASONS, seasonOf, snowSeasonOf } from "../../../shared/src/season.ts";
import { snowUnder } from "../walk/winterSnow.ts";
import { CitySolids } from "../walk/citySolids.ts";
import { MateCam } from "../walk/mateCam.ts";
import { MateCard } from "../ui/mateCard.ts";
import { PhotoMode } from "../ui/photoMode.ts";
import { Atelier } from "../ui/atelier.ts";
import { Painter } from "../ui/painter.ts";
import { Graffiti, OFFICER_TALL } from "../walk/graffiti.ts";
import { FarOfficer, type OfficerAct } from "../render/officer.ts";
import { myArt } from "../render/artTextures.ts";
import { AlbumCard, albumCall } from "../ui/albumCard.ts";
import { PlacesCard } from "../ui/placesCard.ts";
import { RoadCard } from "../ui/roadCard.ts";
import { LookCard } from "../ui/lookCard.ts";
import { baseKey, canPaintRoof, formName, variantCount } from "../render/buildingVariants.ts";
import { modelForZone } from "../render/models.ts";
import { PlaceSigns } from "../render/placeSigns.ts";
import { readSeaReport } from "../render/surfForecast.ts";
import { SURF_WATER_Y, type SurfWaveSim } from "../render/surfWaves.ts";
import { surfReport } from "../ui/surfReport.ts";
import { streetY, streetGround } from "../render/roadTiles.ts";
import { applyCellDiff } from "../../../shared/src/cellDelta.ts";
import * as THREE from "three";
import { Soundtrack, type TunePlace } from "../audio/soundtrack.ts";
import { hideSong, showSong } from "../ui/songChip.ts";
import { WeddingShow } from "./weddingShow.ts";
import { WedSheet, type WedPlace } from "../ui/wedSheet.ts";
import { SONGS } from "../audio/songs.ts";
import { TalkCard, type TalkPartner } from "../ui/talkCard.ts";
import { avatarOfLook } from "../render/personLook.ts";
import { allNews, showIntro, showNews, skipNews } from "../ui/news.ts";
import { checkForUpdate, updateComing, watchForUpdate } from "../ui/updateBanner.ts";
import { showCoopInvite } from "../ui/coopInvite.ts";
import { IsleBook } from "../ui/isleBook.ts";
import { closeIsleCard, showIsleCard } from "../ui/isleCard.ts";
import { FriendsList, type FriendRow } from "../ui/friendsList.ts";
import { RaceDirector } from "../race/raceDirector.ts";
import { RaceBuilder } from "../race/raceBuilder.ts";
import { lineMiddle, TrainBuilder } from "../train/trainBuilder.ts";
import { TrainCard } from "../train/trainCard.ts";
import { RouteCard } from "../wake/routeCard.ts";
import { dockOffset } from "../render/cableLayer.ts";
import { CableTow, type CableRide } from "../wake/cableTow.ts";
import { WakeBuilder } from "../wake/wakeBuilder.ts";
import { CustomRailBuilder } from "../ui/customRailBuilder.ts";
import { railBaseY } from "../render/customRailLayer.ts";
import { TrainRide } from "../train/trainRide.ts";
import { RaceLayer } from "../render/raceLayer.ts";
import { FestCard } from "../ui/festCard.ts";
import { MiniMap } from "../ui/miniMap.ts";
import { MateArrows, type ArrowMate } from "../ui/mateArrows.ts";
import { RideReplay, type RidePose } from "../walk/rideReplay.ts";
import { SlowRide } from "../walk/slowRide.ts";
import { OutsideVisibility } from "../walk/replayModels.ts";
import { GHOST_ID, REPLAY_ID } from "../render/peerFigures.ts";
import { cleanDiveMessage } from "../../../shared/src/diveCoop.ts";
import { cleanMineMessage, type MineMessage } from "../../../shared/src/mine.ts";
import { setNetLost } from "../ui/netBanner.ts";
import { showArrival, endArrival } from "../ui/arrival.ts";
import { REACTIONS, showCoopChip, slotColor } from "../ui/coopFx.ts";
import { BUILD_MENU, LAND_TOOLS } from "../ui/buildMenu.ts";
import { keepLobby, lastLobby } from "../ui/cityThumb.ts";
import { BASE_URL } from "../base.ts";
import { ActionWheel, type WheelItem } from "../ui/actionWheel.ts";
import { SearchBox } from "../ui/searchBox.ts";
import { buildHits, helpHits, personHits, placeHits, type SearchHit } from "./searchIndex.ts";
import { SignalLayer } from "../render/signalLayer.ts";
import { coastPath } from "../ui/coastPath.ts";
import { playVoyage, setVoyageIsland, showVoyagePath, stopVoyage, voyageIslandPath, voyageIslandShown, voyageActive, voyageArrive, voyageFrame, voyageHolding, voyageNeedsIsland, setVoyageFacts, type VoyageFact } from "../ui/voyage.ts";
import { initQuestNudge } from "../ui/questNudge.ts";
import { Coach } from "../ui/coach.ts";
import { COACHED } from "../ui/coachText.ts";
import { openRoomSocket, type RoomSocket } from "./roomSocket.ts";
import { isOwnPresence, PeerPresence, PEER_HEARTBEAT_MS } from "./peerPresence.ts";
import { isTestName, showsTests } from "./testNames.ts";
import { cleanIsle } from "../../../shared/src/farIsle.ts";
import { isLevelRoom } from "../../../shared/src/levels.ts";
import { apiUrl, isDevServer, socketUrl } from "./serverUrl.ts";
import { CloudProfile, type CloudStatus } from "./cloudProfile.ts";
import { CityRenderer, lampHasPower, nameSign } from "../render/CityRenderer.ts";
import { buildLookCity, hourToTick } from "../render/lookCity.ts";
import { loadGfxPreset, saveGfxPreset, type GfxPreset } from "../render/quality.ts";
import { RtsCamera } from "../render/RtsCamera.ts";
import { TwoFingerTracker, type TouchPoint } from "../input/twoFingerCam.ts";
import { diffStormDamage, mergeStormDamage, sameStormDamage, storeStormDamage, stormDamageMap, type DamagedBuilding } from "../../../shared/src/index.ts";
import {
  DEMO_BUDDY_ID,
  DEMO_BUDDY_NAME,
  DemoBuddy,
  LOCAL_SELF_ID,
  loadDemoBuddyPref,
  saveDemoBuddyPref,
} from "./demoBuddy.ts";
import { avatarShirtHex, avatarShirtNum, avatarSkinNumber, defaultAvatarForSeed, sanitizeAvatarConfig, type AvatarConfig } from "../ui/avatarConfig.ts";
import { openGeneratorGame } from "../ui/generatorGame.ts";
import { createHud, type HomeAct, type InspectStat, type InspectTrade, type InspectView, type LobbyPlayerCard, type RoomCard, type ToolId } from "../ui/hud.ts";
import { wallet } from "./wallet.ts";
import { mountCoinNote, paintShopItem, Shop } from "../ui/shop.ts";
import { buildSound } from "../audio/materials.ts";
import { getAudioSettings, listenToMenus, loopSound, playRecord, playSfx, playSound, recordLevel, setAudioMode, setAudioSettings, unlockAudio, updateAudioScene, updateRideAudio, type Sound } from "../audio/sfx.ts";
import { sampleAudioScene } from "../audio/scene.ts";
import { bindAudioControls } from "../ui/audioPanel.ts";
import { mountEyeSetting } from "../walk/eyeCam.ts";
import { CityLife } from "../ui/cityLife.ts";
import { splashCovers } from "../ui/splash.ts";
import { BugReporter, type BugScene } from "../ui/bugReporter.ts";
import { CityFeedbackBoard } from "../ui/cityFeedbackBoard.ts";
import { FamilyDirectoryPanel } from "../ui/familyDirectory.ts";
import { OrderBoardView } from "../ui/orderBoard.ts";
import { ZooView } from "../ui/zooView.ts";
import { WildlifeCard } from "../ui/wildlifeCard.ts";
import { currentStyle, setStyle as setGfxStyle, type GfxStyle } from "../render/styleFx.ts";
import { ParkView } from "../ui/parkView.ts";
import { WalkMode } from "../ui/walkMode.ts";
import { BalloonRide } from "../walk/balloonRide.ts";
import { PierWheelRide } from "../walk/pierWheelRide.ts";
import { ANGLER_TAG, FishingMode } from "../walk/fishingMode.ts";
import { FishingUi } from "../ui/fishingUi.ts";
import {
  InMemoryHuntingStore,
  HUNTING_SPECIES_BY_KIND,
  HUNTING_WEAPONS,
  HUNTING_WEAPON_BY_ID,
  HUNTING_SCOPE_BY_ID,
  HUNTING_LURE_BY_ID,
  HUNTING_CAMO_BY_ID,
  HUNTING_GEAR_BY_ID,
  type HuntingAnimalKind,
  type HuntingCatch,
  type HuntingGearId,
} from "../walk/huntingStore.ts";
import { HuntingSim, cityHourOf, findNearbyHuntingStand, timePeriodOf, type HuntingAnimal } from "../walk/huntingSim.ts";
import { HuntingUi, type HuntingTrack } from "../ui/huntingUi.ts";
import { PlaneFlight, type PlaneKind } from "../walk/planeFlight.ts";
import { glide } from "../walk/glide.ts";
import { PitbikeRide } from "../walk/pitbikeRide.ts";
import { ExcavatorRide } from "../walk/excavatorRide.ts";
import { emptyWakeSeats, takeWakeSeat, wakeRoleOf, type WakeBoatPose, type WakePosePayload, type WakeRole, type WakeSeats } from "../../../shared/src/wakeCoop.ts";
import { WakeboardRide, type WakeCrew, type WakeboardTrickKind } from "../walk/wakeboardRide.ts";
import { CanvasSize } from "../render/canvasSize.ts";
import { SurfRide } from "../walk/surfRide.ts";
import type { AnimalPlace } from "../render/seaAnimals.ts";
import { ANIMAL_NAMES, AnimalPhoto } from "../ui/animalPhoto.ts";
import { SkateRide } from "../walk/skateRide.ts";
import { noteVisit, visitOf } from "./visits.ts";
import { BoatVisit, arrivalSpot } from "../walk/boatVisit.ts";
import { WaterRide, boatWater, openWaterNear } from "../walk/waterRide.ts";
import { LandRide } from "../walk/landRide.ts";
import { behindTruck, ParkedTruck, type TruckSpot } from "../walk/parkedTruck.ts";
import { LandGuestRide } from "../walk/landGuestRide.ts";
import type { LandKind } from "../walk/landPhysics.ts";
import { WATER_KINDS, type WaterKind } from "../walk/waterPhysics.ts";
import type { SkateTrickId } from "../walk/skateTricks.ts";
import { RunBuilder } from "../ui/runBuilder.ts";
import { LiftBuilder, type LiftEditDraft, type LiftNodeDraft } from "../ui/liftBuilder.ts";
import { RopeLine } from "../render/skiLiftModels.ts";
import { myKit, pickSort } from "../walk/snowKit.ts";
import { ownedDesigns, sportGoals, wearEverywhere, wornEverywhere } from "../walk/sportGoals.ts";
import { liftStyleView } from "../ui/liftStylePanel.ts";
import { knobAt } from "../render/runEditLayer.ts";
import { SkateBuilder } from "../ui/skateBuilder.ts";
import { ReefCard } from "../ui/reefCard.ts";
import { coastName } from "../render/surfForecast.ts";
import { agoText, awayFriends } from "../ui/lastPlayed.ts";
import { SnowboardRide, type SnowboardTrickKind, type SkiTreat } from "../walk/snowboardRide.ts";
import {
  currentGoal,
  shopItem,
  withStillTerrain, pickCityTerrainRay, sampleLiveTerrainHeight, worldToTileFloat, type TerrainBrushMode, type TerrainMaterialId, HOUSEMATES, cleanBond, coupleOf, partnerOf, PAIR_BONUS, wedPlaces, wedProblem, type Couple, type Bond,
} from "../../../shared/src/index.ts";
import type { AmbientBalloonInfo } from "../render/ambient.ts";
import { WalkStartBanner } from "../ui/walkStart.ts";
import { SeaLayer } from "../render/seaLayer.ts";
import { routeMiddle } from "../render/routeLayer.ts";
import { findOpenWaterLoop, isSafeOpenWater } from "../walk/wakeboardBoat.ts";
import { metresLeft, routeMetres } from "../render/boatRoute.ts";
import { DiveScene, type DiveInfo } from "../render/diveScene.ts";
import { MineScene, type MineFrameInfo } from "../render/mineScene.ts";
import { SONAR_RANGE, SonarRadar } from "../render/sonarRadar.ts";
import { SEAWORLD_TAG, SeaworldView } from "../ui/seaworldView.ts";
import { VoyageView, type OtherIsland } from "../ui/voyageView.ts";
import { showGuestBar } from "../ui/guestBar.ts";
import { applyBarter, cleanAsk, dealAt, DEALS_A_DAY, DEV_COINS, goodsText, ISLE_SIZES, ISLE_STAGES, isleName, parseIsle, type Errand, type AskFrom, type AskKind, type FriendOnline } from "../../../shared/src/index.ts";
import { HOME_TAG, HomeView } from "../ui/homeView.ts";
import { HouseBoardView, heartsText } from "../ui/houseBoard.ts";
import type { Honours } from "../render/trophies.ts";
import { HomePictures, type Cup, type HomeScene } from "../render/homeScene.ts";
import { SeaPanel, boatDepth, sonarText } from "../ui/seaPanel.ts";
import { MAP_LONG_PRESS_MS, MAP_LONG_PRESS_SLOP } from "../ui/mapContextMenu.ts";
import {
  PlacementController,
  isCityConfirmTool,
  isCityToolRotatable,
  BUILD_ASK_OFF,
  buildAsks,
  mountBuildConfirmBar,
  type BuildConfirmBar,
} from "../ui/buildConfirmBar.ts";
import {
  BUILDINGS,
  CELL_SIZE,
  activeWildlife,
  speciesInfo,
  type WildAnimalState,
  COST,
  PRICE_TIERS,
  budgetForPriceTier,
  cityPoliticsSummary,
  retailBuildingIncome,
  retailPriceTier,
  retailServedHouseholds,
  LEVEL_COUNT,
  ROUTES_MAX,
  freeRouteId,
  nextCustomRailId,
  nearestPadEnd,
  padDeckY,
  CUSTOM_RAILS_MAX,
  type CustomRail,
  pathNear,
  routePath,
  routeProblem,
  waterAround,
  type BoatRoute,
  type CableSetup,
  CABLE_PRICE,
  CABLE_SPEEDS,
  cablePath,
  cableStart,
  wayPath,
  type WakeKind,
  POWER_BIT,
  ServiceKind,
  SKATE_SHAPES,
  stepZoo,
  TRADE,
  WATER_BIT,
  Zone,
  applyCommand,
  cleanHuntingCoopMessage,
  asUint8Array,
  canLook,
  canRotateCityCell,
  cityBuildingRot,
  cityRotYaw,
  LOOK_CELLS_MAX,
  OWN_BOARD,
  defaultCityBuildingRot,
  parkingRot,
  computeSkiRunRoute,
  liftRuns,
  MORE_RUNS,
  downhillRot,
  pisteNear,
  runFacts,
  pistePoint,
  runPath,
  runIsSmooth,
  RUN_LEASH,
  RUN_STEP,
  type Race,
  type RaceSport,
  type RunPoints,
  type SkiRunRoute,
  funparkJoins,
  funparkPose,
  funparkTune,
  funparkYaw,
  isFunparkService,
  isGrindKind,
  liftLight,
  liftLightCost,
  snapFunpark,
  type FunparkPose,
  type FunparkTune,
  isSkiService,
  pickCityRay,
  type CityPickHit,
  beachVisitors,
  cleanChat,
  cleanStreetNews,
  goalProgress,
  giftSpot,
  goalStep,
  supplyPath,
  darkBuilding,
  type GoalStep,
  brushCells,
  cellsUnderBrush,
  buildMeta,
  buildingInfo,
  adjacentToOcean,
  oceanMask,
  citySnowDepth,
  isSkiEntryService,
  liftOfSummit,
  besideMidStation,
  branchDock,
  LIFT_BRANCHES,
  liftBranches,
  liftJoint,
  liftLabel,
  liftMids,
  midStationNear,
  type LiftMid,
  liftOfMidStation,
  skiLiftIncome,
  skiLiftRanking,
  pisteName,
  pisteDifficulty,
  RUN_HALF,
  formatSnowDepth,
  isSnowCannonActive,
  cellsWith,
  countActiveSnowCannons,
  localSnowDepthMeters, snowVisualLiftAt,
  snowCannonBudgetForMode,
  snowCannonMode,
  snowCannonModeLabel,
  type SnowCannonMode,
  type SnowboardPosePayload,
  afterLoadCity,
  airportAnchorOf,
  airportCells,
  skateparkAnchorOf,
  streetPieces,
  streetPiecesOn,
  isWakeStreet,
  streetProblem,
  streetTop,
  nearWaveBeach,
  pierAt,
  pierDeckY,
  pierGroups,
  pierPieceDeckY,
  PIER_HEIGHTS,
  changeFences,
  FENCE_GATE,
  FENCE_GATE_COST,
  FENCE_KINDS,
  canStyleRoad,
  squareOf,
  streetOf,
  fenceAt,
  fenceCost,
  fenceLine,
  fencePoint,
  fenceProblem,
  nearestFence,
  nearestFencePoint,
  pierWheels,
  FISH_SPECIES,
  FISHING_BAITS,
  ownedBaitIds,
  pickFishingOrigin,
  pickNearestWaterForLand,
  waterHabitatAt,
  type FishingOrigin,
  planPier,
  type PierPlan,
  type PierWheel,
  STREET_CELL,
  REEF_COST,
  pieceSpots,
  overPiece,
  isPierStreet,
  skateDiff,
  NO_EXT,
  skateArea,
  skateBounds,
  skateExt,
  skateExtProblem,
  cleanSkateDraft,
  mergeSkate,
  type SkateDraft,
  type SkateExt,
  skateparkCells,
  skateHeight,
  skatePieces,
  skateSite,
  skateValue,
  type SkateKind,
  type SkatePiece,
  tierparkAnchorOf,
  seaworldAnchorOf,
  seaworldIncome,
  hasSeaworld,
  homeStands,
  barterProblem,
  cleanMarket,
  goodStock,
  type MarketMove,
  cleanBoard,
  type MarketOffer,
  isOpen,
  roomAt,
  UP,
  isUp,
  homeTitle,
  mayFurnish,
  HOME_KINDS,
  freshHome,
  HOMES_MAX,
  MARK_KINDS,
  markText,
  type Home,
  TANK_MAX,
  HARPOONS,
  harpoonLevel,
  fishCaught,
  tierparkRoadSide,
  tierparkCells,
  canPlace,
  canPlaceHarbor,
  cellBudget,
  cellCoords,
  cellIndex,
  movableCell,
  moveProblem,
  cellToWorld,
  allocateCityCode,
  cityToSave,
  createCity,
  suggestCityName,
  createLevelCity,
  deleteCityAuth,
  deleteCitySlot,
  forgetCoopJoined,
  loadCityAuth,
  markCoopJoined,
  rememberCityPush,
  type LastPlayed,
  type OpenProfile,
  wasCoopJoined,
  listAllCityIds,
  boostAmount,
  isPlant,
  PLANTS,
  POWER_CLASS_LABEL,
  POWER_ORDERS,
  powerBook,
  powerBreakdown,
  type PowerMood,
  sunAt,
  surgeAt,
  windAt,
  windDirAt,
  windShare,
  SHOW_TOWNS,
  readyTown,
  showTownCode,
  ensureMoneytownSlot,
  listCitySlots,
  validateSkiLiftSpan,
  planRun,
  skiSpanRoute,
  legacyRunPoints,
  validateSkiLiftRoute,
  liftEditCost,
  liftModelOf,
  liftQueueInfo,
  liftWaitText,
  LIFT_TRAM,
  summitRestaurantOf,
  restaurantWorld,
  SUMMIT_RESTAURANT,
  insideSummitRestaurant,
  isSkiLiftStationFree,
  orderSkiLiftStations,
  LIFT_MODELS,
  adoptLegacyLibrary,
  loadCitySlot,
  loadOrCreateClientId,
  mergeRoomLists,
  photoValue,
  type OnlinePlayerEntry,
  employeesAt,
  evaluateLevel,
  farmActionAvailable,
  farmStatus,
  farmYield,
  FARM_UPGRADES,
  foodRatio,
  MINE_MATERIALS,
  MINE_PASSAGE_COUNT,
  canBlastMinePassage,
  mineActionAvailable,
  mineBlastCost,
  mineCellExplore,
  mineDiscoveredMaterials,
  mineMaterialSpec,
  mineMaterialSummary,
  mineMaterials,
  mineOreYield,
  minePassages,
  mineStatus,
  mineTotalVeinCount,
  mineVeinCount,
  type MineMaterial,
  MINE_UPGRADES,
  SMELT_COST,
  isMineAction,
  lumberActionAvailable,
  CARGO_INFO,
  constructionCapacity,
  constructionCompanyReport,
  constructionJobPhase,
  constructionPhaseLabel,
  computeStats,
  liftChairToJoin,
  HOUSE_UPGRADE_LIST,
  HOUSE_UPGRADES,
  houseJobsAt,
  houseUpgradesAt,
  type HouseUpgradeId,
  DRIVER_HIRE_COST,
  depotStatus,
  logisticsOf,
  supplyStatusForBuilding,
  type LogisticsTruck,
  lumberWoodYield,
  staffCounts,
  POST_SLOTS,
  WOOD_STOCK_MAX,
  lumberStatus,
  hasSawmillNear,
  LUMBER_UPGRADES,
  LUMBER_SELL_WOOD,
  LUMBER_SELL_PAYOUT,
  isLumberAction,
  harborYield,
  houseHappiness,
  hubIncome,
  hasActiveTierpark,
  isSupplyBoosted,
  hubSlots,
  mineAutoSmeltRate,
  mineDiscoveredVeinTotal,
  isDeco,
  bigFest,
  contestRivals,
  FEST_INFO,
  festProblem,
  type Fest,
  isSpread,
  SPREAD_MAX,
  isBeach,
  isFarmAction,
  isHub,
  houseReport,
  residentActivityAt,
  logisticsPartner,
  marketMultiplier,
  pendingAt,
  quoteTrade,
  inBounds,
  cellHeight,
  isLine,
  isWorkplace,
  jobOpenings,
  isPipe,
  isRoad,
  isAvenue,
  isDirt,
  avenueCellCost,
  freeTrainId,
  isRail,
  lineBooks,
  stopProblem,
  trainChange,
  trainLines,
  cleanPlace,
  freePlaceId,
  PLACE_KINDS,
  PLACES_MAX,
  type Place,
  trainProblem,
  trainTrack,
  type TrainLine,
  isWater,
  levelById,
  levelRoomCode,
  lineStroke,
  packCells,
  placeBlockReason,
  resolveHarborCell,
  strokeConnected,
  supplyMissingHint,
  wouldReceiveSupply,
  parseChatMessage,
  parseCursor,
  parseLevelRoom,
  refreshUtilities,
  saveToCity,
  writeCitySlotResult,
  restoreCityBackup,
  saveSubstance,
  EMPTY_SUBSTANCE,
  type WriteResult,
  scholarshipCost,
  serviceInfo,
  serviceNearby,
  unemployedAdults,
  isTourism,
  partitionTourismStaff,
  tourismOf,
  traineeLabel,
  reserveByRole,
  tourismCenters,
  waterDir,
  worldToCell,
  writeCity,
  ensureProgress,
  ensureBoard,
  stepOrders,
  stepProgress,
  stepSimulation,
  EVENT_TIMEOUT,
  type EventId,
  tradeBlockReason as hubTradeReason,
  type ChatMessage,
  type CityPushReply,
  type CitySave,
  type CityCall,
  InSessionStormDamageStore,
  StormController,
  stepStormRepairs,
  type StormRepairWorker,
  type CityState,
  type Command,
  type CommandResult,
  type LevelSync,
  type LockSnapshot,
  type PublicPlayer,
  type RoomListEntry,
  type ServiceId,
  type SimMeta,
  type StatePayload,
  type WelcomePayload, type SpeedClock, CITY_WALK_SPEED,
  WALK_EYE,
  cityBlocked,
  cityPointBlocked,
  guestMay,
  isBridge,
  TERRAIN_WATER_LEVEL,
  useDrawnSolids,
  cityGroundY,
  CALL_INFO,
  cityStart,
  cityStreetStart,
  cityWalkNear,
  ROOM_MAX_PLAYERS,
  BOAT_BUILD_TICKS,
  BOAT_COST,
  BOATS_PER_HARBOR,
  DIVE_RADIUS,
  HOLD_MAX,
  MONSTER_BOUNTY,
  boatBlockReason,
  itemName,
  itemPrice,
  seaSpots,
  waterCellAt,
  waterPath,
  clampSeaTarget,
  depthFor,
  type ResearchBoat,
  parseBrawlSnapshot,
  type SeaOp,
  DAY_TICKS,
  RANKS,
  hasRelief,
  townSpot,
  rankFor,
} from "../../../shared/src/index.ts";
import { isLevelOpen, loadUnlockedLevel, savePlayerName, unlockAfterWin } from "../ui/levelProgress.ts";
import {
  migrateLegacyName,
  createProfile,
  deleteProfile,
  updateProfileAvatar,
  listProfiles,
  setActiveProfile,
  profileStats,
  type PlayerProfile,
} from "../ui/profiles.ts";
import { listSeenPlayers, rememberPlayers } from "../ui/seenPlayers.ts";
import { isCompactHud, onCompactHudChange } from "../ui/layout.ts";
import { filledCells } from "../../../shared/src/cells.ts";
import { PerfRecorder } from "./perfRecorder.ts";
import { devPrefs, devTune, setDevPreview, setDevTune, viewSeason, zoomSens } from "./devPrefs.ts";
import { cleanDevTune, isPlainTune, plainTune, type DevTune } from "../../../shared/src/devTune.ts";
import { applyRoomClock, gameSpeed, resetSpeed, setLocalSpeed, setSpeedRequester } from "./gameSpeed.ts";
import { mountTimeBar } from "../ui/timeBar.ts";
import { coopLog, coopPresence, coopReset, coopSays } from "../ui/coopToast.ts";
import { Bell } from "../ui/bell.ts";
import { AWAY_MS, changesSince, leaveBehind, leftBehind, type Left } from "../ui/comeBack.ts";
import { Welcome } from "../ui/welcome.ts";
import { FULL_COINS, Passport, STAMP_COINS, STAMPS } from "../ui/passport.ts";
import { PassportCard, showStamp } from "../ui/passportCard.ts";
import { CityTour } from "./cityTour.ts";
import { showTourCover } from "../ui/tourCover.ts";
import { CallCard } from "../ui/callCard.ts";
import { goToJail, leaveJail } from "../ui/jail.ts";
import { Duty, type DutyKind } from "../walk/duty.ts";
import { CallLayer, type ShownCar } from "../render/callLayer.ts";
import { CrewLayer } from "../render/crewLayer.ts";
import { loadSticks, stickSize } from "../ui/stickLook.ts";
import { StickSheet } from "../ui/stickSettings.ts";
import { mountDevMenu, openDevMenu, paintDevMenu } from "../ui/devMenu.ts";
import { mountWaveDebugUi, paintWaveDebugUi, updateWaveDebugReadout } from "../ui/waveDebugUi.ts";
import type { WaveDebugConfig } from "../render/waveDebug.ts";

const AUTO_SAVE_MS = (() => {
  const raw = Number(new URLSearchParams(location.search).get("autosave"));
  return Number.isFinite(raw) && raw >= 250 ? raw : 120_000;
})();

/** Stands for "free in the city" where otherwise the cell of a skate park is kept. */
const STREET_BUILD = STREET_CELL;
const STREET_VIEW = 58;
/** Closer in the camera looks flat along the street and houses hide the new piece. */
const NEW_PIECE_VIEW = 96;

/** What friends call each other to. */
const MEET_NAMES: Record<AskKind, string> = {
  here: "Komm zu mir", surf: "Surfen", wake: "Wakeboard", jetski: "Jetski", snow: "Snowboard", skate: "Skaten", pitbike: "Pitbike", bmx: "BMX",
  house: "Zu mir nach Hause", billard: "Billard bei mir", mine: "Mine", seaworld: "Meereswelt", msg: "", yes: "", no: "",
};
const HINTS: Partial<Record<ToolId, string>> = {
  inspect: "Lupe: Straßen, Häuser und fahrende Autos anklicken.",
  road: `Straße ziehen. Gerade oder eine rechtwinklige Ecke. ${COST.road} € pro Feld, über Wasser automatisch eine Brücke für ${COST.bridge} €.`,
  fill: `Land aufschütten, ${COST.fill} € pro blaues Wasserfeld auf der Karte (Küste, Fluss, See). Das Meer außerhalb der Karte hat keine Felder.`,
  flatten: `Gelände einebenen, ${COST.flatten} € pro Feld. Unebene Hänge werden zum flachen Baupad. Ziehen geht.`,
  raise: `Gelände anheben, ${COST.raise} € pro Stufe (max. 5). Die Stufe wird eben. Ziehen formt eine Fläche.`,
  cottage: `${BUILDINGS.cottage.name}, direkt an einer Straße. ${BUILDINGS.cottage.cost} €.`,
  apartments: `${BUILDINGS.apartments.name}, direkt an einer Straße. ${BUILDINGS.apartments.cost} €.`,
  tower: `${BUILDINGS.tower.name}, direkt an einer Straße. ${BUILDINGS.tower.cost} €.`,
  shop: `${BUILDINGS.shop.name}, direkt an einer Straße. ${BUILDINGS.shop.cost} €.`,
  office: `${BUILDINGS.office.name}, direkt an einer Straße. ${BUILDINGS.office.cost} €.`,
  mall: `${BUILDINGS.mall.name}, direkt an einer Straße. ${BUILDINGS.mall.cost} €.`,
  workshop: `${BUILDINGS.workshop.name}, direkt an einer Straße. ${BUILDINGS.workshop.cost} €.`,
  factory: `${BUILDINGS.factory.name}, direkt an einer Straße. ${BUILDINGS.factory.cost} €.`,
  plant: `${BUILDINGS.plant.name}, direkt an einer Straße. ${BUILDINGS.plant.cost} €.`,
  farm: `${BUILDINGS.farm.name}. Startet mit Getreide. Im Infofenster Tiere kaufen oder Hof verbessern. ${BUILDINGS.farm.cost} €.`,
  line: `Versorgungsleitung für Strom und Wasser: klicken und L ziehen. Kosten am Zeiger. Bestehende Leitungen und versorgte Gebäude sind Anschluss. Rechtsklick reißt nur die Leitung ab.`,
  pipe: `Versorgungsleitung für Strom und Wasser: klicken und L ziehen. Kosten am Zeiger. Bestehende Leitungen und versorgte Gebäude sind Anschluss. Rechtsklick reißt nur die Leitung ab.`,
  train: "Einschienenbahn: Linien ansehen, ändern oder neu bauen.",
  mine: `${BUILDINGS.mine.name}. Arbeiter fördern Erz; mit Schmelzofen wird Stahl für Schienen. ${BUILDINGS.mine.cost} € · ${BUILDINGS.mine.woodCost} Holz.`,
  lumber: `${BUILDINGS.lumber.name}. Arbeiter fällen Bäume und liefern Bauholz. Im Infofenster zum Sägewerk ausbauen. ${BUILDINGS.lumber.cost} € (kein Holz nötig).`,
  power: `Gaskraftwerk auf freies Land. ${COST.power.toLocaleString("de-DE")} €.`,
  windmill: `Windrad dorthin, wo es rot oder gelb leuchtet: da weht viel Wind. ${COST.windTurbine.toLocaleString("de-DE")} €.`,
  solarpark: `Solarpark auf freies Land. Liefert nur tagsüber. ${COST.solarPark.toLocaleString("de-DE")} €.`,
  waveplant: `Wellenkraftwerk ins Meer, bis 3 Felder vor die Küste. ${COST.wavePlant.toLocaleString("de-DE")} €.`,
  hydroplant: `Wasserkraftwerk in einen Fluss oder See, direkt ans Ufer. ${COST.hydroPlant.toLocaleString("de-DE")} €.`,
  coalplant: `Kohlekraftwerk neben eine Straße, mit Abstand zu Häusern. ${COST.coalPlant.toLocaleString("de-DE")} €.`,
  battery: `Batteriespeicher an eine Leitung oder ein versorgtes Haus. ${COST.battery.toLocaleString("de-DE")} €.`,
  water: `Wasserwerk direkt neben eine Straße. ${COST.water} €.`,
  school: `Schule, damit Bewohner einen Abschluss bekommen. ${COST.school} €.`,
  university: `Universität für bessere Jobs. ${COST.university} €.`,
  clinic: `Klinik. ${COST.clinic} €.`,
  police: `Polizei. ${COST.police} €.`,
  fire: `Feuerwehr. ${COST.fire} €.`,
  park: `Park. ${COST.park} €.`,
  parking: `Parkplatz neben eine Straße. ${COST.parking.toLocaleString("de-DE")} €. Acht Stellplätze – sonst suchen Autos, hupen und die Leute beschweren sich.`,
  airport: `Flughafen. ${COST.airport.toLocaleString("de-DE")} €. Schneller, teurer Handel. Logistik-Verbund mit einem Hafen in der Nähe.`,
  harbor: `Hafen direkt am Meer, auf Sand oder Land. ${COST.harbor.toLocaleString("de-DE")} €. Der Steg ragt ins Wasser. Straße, Strom und Wasser danach anschließen.`,
  wheel: `Riesenrad (Wahrzeichen) neben eine Straße. ${COST.wheel.toLocaleString("de-DE")} €. Macht die Nachbarschaft glücklich.`,
  supermarket: `Supermarkt neben eine Straße. ${COST.supermarket.toLocaleString("de-DE")} €. Versorgt Haushalte; Lebensmittelpreis im Gebäudefenster einstellbar.`,
  gasstation: `Tankstelle neben eine Straße. ${COST.gasStation.toLocaleString("de-DE")} €. Versorgt Pendler; Spritpreis im Gebäudefenster einstellbar.`,
  ski_lift: `Liftanlage (${COST.skiLift.toLocaleString("de-DE")} €): Setz die erste Station, dann die zweite. Beide kannst du danach noch verschieben.`,
  ski_lodge: `Berghütte am Hang (${COST.skiLodge.toLocaleString("de-DE")} €). Steigert Wintertourismus & Einnahmen.`,
  ski_rental: `Equipment-Verleih an der Piste (${COST.skiRental.toLocaleString("de-DE")} €). Snowboard- & Ski-Verleih.`,
  snow_cannon: `Schneekanone (${COST.snowCannon.toLocaleString("de-DE")} €). Erzeugt aktiven Kunstschnee für die Piste (Auto / Ein / Aus).`,
  fp_kicker: `Funpark-Kicker (${COST.fpKicker.toLocaleString("de-DE")} €). Liegt in Fahrtrichtung, R dreht. Nach dem Bauen antippen zum Einstellen.`,
  fp_rail: `Funpark-Rail (${COST.fpRail.toLocaleString("de-DE")} €). Rastet hinter anderen ein, R dreht. Nach dem Bauen antippen zum Einstellen.`,
  fp_box: `Funpark-Funbox (${COST.fpBox.toLocaleString("de-DE")} €). Rastet hinter Rails ein, R dreht. Nach dem Bauen antippen zum Einstellen.`,
  fp_pipe: `Funpark-Halfpipe (${COST.fpPipe.toLocaleString("de-DE")} €). Mit R drehen für gewaltige Airs.`,
  cityhall: `Rathaus (Wahrzeichen) neben eine Straße. ${COST.hall.toLocaleString("de-DE")} €. +6 % Einnahmen.`,
  tvtower: `Fernsehturm (Wahrzeichen) neben eine Straße. ${COST.tower.toLocaleString("de-DE")} €. Tourismus und Einnahmen.`,
  seaworld: `Meereswelt auf 3×3 freien Feldern an einer Straße. ${COST.seaworld.toLocaleString("de-DE")} €. Hier leben die Fische, die du beim Tauchen behältst.`,
  pier: "Pier am Wellenstrand: Am Ufer ansetzen und Länge ins Wasser ziehen. R dreht, danach bestätigen. Mit Anglern, Ständen & Riesenrad.",
  tackle_shop: `Angelladen (${COST.tackleShop.toLocaleString("de-DE")} €). Auf jedes freie Land- oder Strandfeld setzen – dort kaufst du bessere Köder für Taler.`,
  dike: `Deich (${COST.dike.toLocaleString("de-DE")} €). An Küste oder Flussufer setzen – hält Hochwasser im Umkreis fern.`,
  lightning_rod: `Blitzableiter (${COST.lightningRod.toLocaleString("de-DE")} €). Fängt Blitze im Umkreis ab und schützt Gebäude vor Sturmschäden.`,
  skatepark: `Skatepark auf 4×4 freien Feldern. ${COST.skatepark.toLocaleString("de-DE")} €. Danach antippen zum Fahren und Umbauen.`,
  tierpark: `Erlebnispark neben eine Straße. ${COST.tierpark.toLocaleString("de-DE")} €. Eingangstor zum eigenen Park-Level: Gehege, Wege und Stände baust du darin.`,
  deco_allotment: `Schrebergarten zum Verschönern, auf jedes freie Feld. ${COST.decoAllotment} €. R dreht.`,
  deco_picnic: `Picknickwiese zum Verschönern, auf jedes freie Feld. ${COST.decoPicnic} €. R dreht.`,
  deco_playground: `Spielplatz zum Verschönern, auf jedes freie Feld. ${COST.decoPlayground} €. R dreht.`,
  deco_orchard: `Obstwiese zum Verschönern, auf jedes freie Feld. ${COST.decoOrchard} €. R dreht.`,
  deco_pitch: `Bolzplatz zum Verschönern, auf jedes freie Feld. ${COST.decoPitch} €. R dreht.`,
  deco_pingpong: `Tischtennis zum Verschönern, auf jedes freie Feld. ${COST.decoPingpong} €. R dreht.`,
  own_bungalow: "Dein eigenes Haus: auf ein freies Feld tippen. Bezahlt wird mit deinen Talern.",
  own_strand: "Dein Strandhaus: auf ein freies Feld tippen, gern direkt am Meer. Bezahlt wird mit deinen Talern.",
  own_berg: "Deine Berghütte: auf ein freies Feld tippen, gern oben am Hang. Bezahlt wird mit deinen Talern.",
  own_stadt: "Dein Stadthaus: auf ein freies Feld tippen. Bezahlt wird mit deinen Talern.",
  own_villa: "Deine Villa: auf ein freies Feld tippen. Bezahlt wird mit deinen Talern.",
  lamp: `Laterne für die Nacht. Auf Straße oder Leitung; leitet Strom weiter. ${COST.lamp} €.`,
  bulldoze: "Ziehen reißt Felder in einer Linie ab. Bei Leitungen reicht auch Rechtsklick auf die Leitung.",
};

const SERVICES: Partial<Record<ToolId, ServiceId>> = {
  power: ServiceKind.Power,
  windmill: ServiceKind.WindTurbine,
  solarpark: ServiceKind.SolarPark,
  waveplant: ServiceKind.WavePlant,
  hydroplant: ServiceKind.HydroPlant,
  coalplant: ServiceKind.CoalPlant,
  battery: ServiceKind.Battery,
  water: ServiceKind.Water,
  school: ServiceKind.School,
  clinic: ServiceKind.Clinic,
  police: ServiceKind.Police,
  fire: ServiceKind.Fire,
  park: ServiceKind.Park,
  parking: ServiceKind.Parking,
  logistics: ServiceKind.Logistics,
  construction: ServiceKind.Construction,
  supermarket: ServiceKind.Supermarket,
  gasstation: ServiceKind.GasStation,
  ski_lift: ServiceKind.SkiLift,
  ski_lodge: ServiceKind.SkiLodge,
  ski_rental: ServiceKind.SkiRental,
  tackle_shop: ServiceKind.TackleShop,
  hunting_stand: ServiceKind.HuntingStand,
  butcher: ServiceKind.Butcher,
  dike: ServiceKind.Dike,
  lightning_rod: ServiceKind.LightningRod,
  snow_cannon: ServiceKind.SnowCannon,
  fp_kicker: ServiceKind.FunparkKicker,
  fp_rail: ServiceKind.FunparkRail,
  fp_box: ServiceKind.FunparkBox,
  fp_pipe: ServiceKind.FunparkPipe,
  university: ServiceKind.University,
  airport: ServiceKind.Airport,
  harbor: ServiceKind.Harbor,
  lamp: ServiceKind.Lamp,
  wheel: ServiceKind.Wheel,
  cityhall: ServiceKind.CityHall,
  tvtower: ServiceKind.Tower,
  skatepark: ServiceKind.Skatepark,
  own_bungalow: ServiceKind.OwnBungalow,
  own_strand: ServiceKind.OwnBeach,
  own_berg: ServiceKind.OwnChalet,
  own_stadt: ServiceKind.OwnTown,
  own_villa: ServiceKind.OwnVilla,
  seaworld: ServiceKind.Seaworld,
  deco_allotment: ServiceKind.DecoAllotment,
  deco_picnic: ServiceKind.DecoPicnic,
  deco_playground: ServiceKind.DecoPlayground,
  deco_orchard: ServiceKind.DecoOrchard,
  deco_pitch: ServiceKind.DecoPitch,
  deco_pingpong: ServiceKind.DecoPingPong,
  tierpark: ServiceKind.Tierpark,
  tourism: ServiceKind.Tourism,
};

const REASONS: Record<string, string> = {
  sea_boat: "Hier geht kein weiteres Forschungsboot: höchstens 2 pro Hafen und 6 pro Stadt, und am Steg muss Wasser sein.",
  sea_gone: "Dieses Boot gibt es nicht mehr.",
  sea_diving: "Erst auftauchen: An diesem Boot taucht noch jemand.",
  sea_building: "Das Boot wird noch gebaut.",
  sea_no_harbor: "Kein Hafen mit Wasser am Steg.",
  sea_unreachable: "Dort kommt das Boot nicht hin. Ein Ziel im offenen Wasser antippen.",
  sea_moving: "Erst anhalten lassen, dann tauchen.",
  sea_taken: "An diesem Boot taucht schon jemand.",
  sea_hold: "Laderaum voll. Zum Hafen fahren und verkaufen.",
  sea_no_world: "Fische behalten geht erst mit einer Meereswelt. Du findest sie im Baumenü unter Freizeit.",
  sea_tank: `Das Aquarium ist voll (${TANK_MAX} Fische). Verkauf dort zuerst einen.`,
  sea_slow: "Kurz nachladen …",
  sea_taken_find: "Das hat schon jemand geborgen.",
  sea_far: "Zu weit vom Boot entfernt.",
  sea_empty: "Nichts an Bord zum Verkaufen.",
  sea_not_home: "Verkaufen geht nur am Hafen. Fahr das Boot zurück.",
  guest: "Du bist hier zu Gast. Frag unten, ob du mitbauen darfst.",
  sea_owner: "Das ist das Boot von jemand anderem. Tauchen darfst du trotzdem.",
  power_none: "Bau zuerst ein Kraftwerk.",
  power_fine: "Der Strom reicht gerade, Notstrom ist nicht nötig.",
  room_full: `Raum voll: hier bauen schon ${ROOM_MAX_PLAYERS} Leute. Gleich noch einmal versuchen oder eine eigene Stadt starten.`,
  bad_room: "Der Raumname braucht mindestens zwei Buchstaben oder Ziffern.",
  level_mismatch: "Dieser Raum läuft auf einem anderen Level.",
  funds: "Für den Rest der Fläche reicht das Geld nicht.",
  max_drivers: "Alle 4 Fahrerplätze dieser Spedition sind besetzt.",
  steel: "Zu wenig Stahl. Bau ein Bergwerk, stell Arbeiter an und schmelze Erz im Ofen.",
  wood: "Zu wenig Holz – baue eine Holzfällerhütte.",
  ore: "Zu wenig Erz im Lager. Mehr Arbeiter im Bergwerk fördern schneller.",
  locked: "Diese Felder belegt gerade der andere Spieler.",
  empty: "Nichts zu bauen.",
  rejected: "Die Fläche nimmt das so nicht an.",
  not_mountain: "Liftanlage nur an einem echten Berg — Gelände ist zu flach oder zu niedrig.",
  no_university: "Studium braucht eine Schule und eine Universität in der Stadt.",
  no_stock: "Dafür reicht die Nahrung nicht.",
  stock_full: "Der Nahrungsspeicher ist voll.",
  no_market: "Dafür braucht die Stadt das passende Gewerbe oder die Industrie.",
  busy: "Alle Handelsplätze sind belegt. Warte auf die Schiffe oder Flugzeuge.",
  zoo_off: "Den Zoo gibt es nur in freien Städten, nicht in Levels.",
  zoo_gone: "Dieses Tier oder Gehege gibt es nicht mehr.",
  zoo_name: "Name: 1–18 Zeichen, Buchstaben, Ziffern, Leerzeichen und . ' - &.",
  zoo_no_habitat: "Hier steht kein Gehege.",
  zoo_wrong_habitat: "Diese Art passt nicht in dieses Gehege.",
  zoo_predator: "Raubtiere leben nur mit Artgenossen – das gäbe Ärger im Gehege.",
  zoo_full: "Im Gehege ist kein Platz mehr.",
  wildlife_off: "Wilde Tiere erscheinen nur in freien Städten.",
  wildlife_gone: "Dieses Wildtier ist bereits fort.",
  wildlife_busy: "Der Zoo-Ranger ist bereits unterwegs zu diesem Tier.",
  wildlife_no_road: "Bau eine Straße in diese Region, damit der Zoo-Ranger ausrücken kann.",
  wildlife_no_habitat: "Im Erlebnispark fehlt noch ein passendes freies Gehege.",
  zoo_items_full: "Mehr Einrichtung passt nicht ins Gehege.",
  zoo_spot_taken: "Der Platz ist schon belegt.",
  zoo_full_bowls: "Napf und Trog sind schon voll.",
  zoo_cooldown: "Das Tier braucht kurz Ruhe.",
  zoo_need_toy: "Zum Spielen braucht das Gehege ein Spielzeug.",
  park_none: "Erst einen Erlebnispark in der Stadt bauen.",
  park_blocked: "Hier ist kein Platz frei.",
  park_nothing: "Hier steht nichts zum Abreißen.",
  park_edge: "Der Eingang muss an den Rand des Parks.",
  park_no_stand: "Hier steht kein Stand.",
  coaster_path_low: "Über Wege nur ab Höhe 2 – erst mit Steigungen hochfahren.",
  coaster_habitat: "Über Gehege nur ab Höhe 2 – erst mit Steigungen hochfahren. Die Stützen stehen nicht im Gehege.",
  coaster_support: "Für die Stütze ist kein freier Boden (nicht im Gehege, auf einem Weg oder auf einem Gebäude).",
  coaster_track: "Da liegt schon eine Achterbahn.",
  coaster_blocked: "Hier steht etwas im Weg.",
  coaster_edge: "Die Strecke muss im Park bleiben.",
  coaster_no_path: "Hier passt keine Station.",
  queue_none: "Hier ist kein Platz für eine Warteschlange zwischen Weg und Station.",
  queue_blocked: "Die Warteschlange braucht freie Felder.",
  queue_long: "Die Warteschlange ist zu lang.",
  queue_head: "Die Warteschlange muss neben der Station beginnen.",
  queue_chain: "Die Felder der Warteschlange müssen zusammenhängen.",
  queue_no_path: "Die Warteschlange muss an einen Weg anschließen.",
  coaster_closed: "Der Rundkurs ist schon geschlossen.",
  coaster_high: "Höher geht es nicht.",
  coaster_low: "Für eine Abfahrt muss die Strecke erst hoch.",
  coaster_cross: "Die Strecke darf sich nicht selbst kreuzen.",
  coaster_max: "Mehr als 4 Achterbahnen passen nicht in den Park.",
  coaster_gone: "Diese Achterbahn gibt es nicht mehr.",
  coaster_name: "Der Name darf nicht leer sein.",
  coaster_style: "Diese Farbe oder Wagenzahl gibt es nicht (2 bis 5 Wagen).",
  janitor_max: "Mehr Hausmeister braucht der Park nicht (höchstens 6).",
  janitor_none: "Es ist kein Hausmeister angestellt.",
  no_staff: "Niemand ohne Arbeit oder keine freie Stelle. Mehr Wohnhäuser bringen neue Leute.",
  no_reserve: "Dafür braucht es jemanden in der Reserve. Leute im Tourismuszentrum ausbilden oder eine Stellenausschreibung starten.",
  posting_busy: "Für diese Rolle läuft schon eine Stellenausschreibung.",
  posting_none: "Es läuft keine Ausschreibung für diese Rolle.",
  has_reserve: "In der Reserve ist schon jemand — den kannst du direkt einstellen.",
  ranger_later: "Ranger kannst du ausbilden und in der Reserve halten. Der Einsatz im Park folgt später.",
  staff_none: "Diese Person ist nicht mehr in der Liste.",
  staff_busy: "Die Person ist gerade in der Schulung.",
  staff_trained: "Die Person ist schon gut geschult.",
  act_tile: "Hier geht das nicht: Es muss ein freier Wegabschnitt sein, der zum Eingang führt.",
  act_max: "Mehr Künstler und Maskottchen passen nicht in den Park (höchstens 8).",
  act_none: "Hier steht niemand.",
  coaster_nothing: "Es gibt kein Teil zum Zurücknehmen.",
  coaster_noroute: "Kein Weg zurück zur Station gefunden – bau näher heran oder in eine andere Richtung.",
  coaster_long: "Die Strecke ist lang genug (höchstens 120 Teile).",
  coaster_open: "Erst den Rundkurs zur Station schließen.",
  coaster_untested: "Erst eine Testfahrt machen.",
  coaster_slow: "Zu wenig Schwung: der Zug schafft den Hügel nicht.",
  coaster_chain: "Hier braucht es keinen Kettenlift – der Zug hat noch Schwung.",
  coaster_steep: "Zu steil: nach einer steilen Abfahrt erst ein ebenes Stück.",
  coaster_stall: "Testfahrt: Der Zug bleibt hängen – mehr Kettenlift vor Looping oder langen Geraden.",
  flat_edge: "Das 2×2-Feld muss ganz im Park liegen.",
  flat_blocked: "Hier ist schon etwas — nur auf freier Wiese neben einem Weg.",
  flat_no_path: "Setze das Geschäft direkt an einen Weg, damit Gäste anstehen können.",
  park_move_none: "Hier steht nichts, das sich verschieben lässt.",
  move_none: "Das lässt sich nicht verschieben (Straßen, Leitungen, Hafen, Flughafen und Erlebnispark bleiben stehen).",
  move_same: "Gleicher Platz.",
  move_edge: "Außerhalb der Karte.",
  move_water: "Nicht aufs Wasser.",
  move_busy: "Da steht schon etwas.",
  move_road: "Gebäude brauchen eine Straße direkt daneben.",
  move_spot: "Dort passt es nicht hin.",
  flat_max: "Mehr Flachfahrgeschäfte passen gerade nicht in den Park.",
  flat_gone: "Dieses Geschäft gibt es nicht mehr.",
};


/** Example city built by the worker; null when that failed. */
interface TickMessage {
  t: "tick";
  generation: number;
  cells: Uint8Array;
  meta: SimMeta;
  stormRepairAck?: number;
}

/** 0.139: a teammate marker travels as chat text "Schau hier! [@x,y]" (server keeps it authoritative). */
const PING_RE = /\s*\[@(\d{1,3}),(\d{1,3})\]$/;

/** `back`: the command that takes a build in the park back; in the city the cells are torn down. */
interface UndoEntry {
  cells: number[];
  layer: "bulldoze" | "line" | "pipe";
  label: string;
  spent: number;
  back?: Command;
}

type TerrainBrushSize = "small" | "medium" | "large" | "mountain" | "giant";

export class Game {
  private readonly city: CityState = createCity();
  private readonly camera: RtsCamera;
  private readonly view: CityRenderer;
  private readonly storm = new StormController();
  private readonly stormDamage = new InSessionStormDamageStore();
  private readonly stormWorkers: StormRepairWorker[] = [];
  private stormSaveDirty = false;
  private stormNetLoading = false;
  private stormSent = new Map<number, DamagedBuilding>();
  private stormFlight: { id: string; acked: boolean; paid: number } | null = null;
  private stormSyncAt = 0;
  private stormRepairSeq = 0;
  private stormRepairPending: { seq: number; cost: number }[] = [];
  private stormPill: HTMLElement | null = null;
  private stormPillKey = "";
  private lastObservedStormEvent = "";
  private readonly worker: Worker;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hit = new THREE.Vector3();
  private readonly hud = createHud({
    onTool: (tool) => this.setTool(tool === "tf_raise" ? this.lastBrush : tool),
    onGoalStep: (step) => this.goalStep(step),
    onOverlay: (overlay, enabled) => {
      if (enabled && (overlay === "mood" || overlay === "services" || overlay === "logistics")) {
        this.overlays.mood = false;
        this.overlays.services = false;
        this.overlays.logistics = false;
      }
      this.overlays[overlay] = enabled;
      saveOverlays(this.overlays);
      this.hud.setOverlays(this.liveOverlays());
      this.publish();
    },
    onLeave: () => this.leave(),
    onNewSolo: () => { void this.startNewCoop(); },
    onNewCoop: () => { void this.startNewCoop(); },
    onContinue: () => {
      const id = this.activeCityId ?? this.currentProfileCities()[0]?.id;
      if (id) void this.openCoopCity(id);
      else void this.startNewCoop();
    },
    onOpenSolo: (code) => { void this.openCoopCity(code); },
    onOpenCoop: (code) => { void this.openCoopCity(code); },
    onPickProfile: (id) => this.pickProfile(id),
    onCreateProfile: (name, avatar) => this.makeProfile(name, avatar),
    onUpdateProfileAvatar: (avatar) => this.updateCurrentProfileAvatar(avatar),
    onDeleteProfile: (id) => this.removeProfile(id),
    onOpenProfile: (key) => this.openProfile(key),
    isOwnProfile: (id) => this.cloud.isOwn(id),
    onSwitchProfile: () => this.showProfilePicker(),
    onJoinCode: (code) => this.joinByCode(code),
    onOpenLobby: () => this.openLobby(),
    onLobbyBack: () => this.closeLobby(),
    onStartLevel: (id) => this.startLevel(id, true),
    onStartLevelCoop: (id) => this.startLevel(id, true),
    onRetryLevel: () => this.retryLevel(),
    onNextLevel: () => this.nextLevel(),
    onOpenLevelSelect: () => this.openLobby(true),
    onToggleBrief: () => this.setBriefOpen(!this.briefOpen),
    onCloseBrief: () => this.setBriefOpen(false),
    onToggleRoster: () => this.setRosterOpen(!this.rosterOpen),
    onToggleChat: () => this.setChatOpen(!this.chatOpen),
    onSendChat: (text) => this.sendChat(text),
    onFocusPlayer: (id) => this.focusPlayer(id),
    onFollowPlayer: (id) => this.toggleFollow(id),
    onLetBuild: (id, on) => this.letBuild(id, on),
    onReact: (id) => this.sendReaction(id),
    onNameReady: (value) => this.acceptName(value),
    onTogglePan: () => this.setPanMode(!this.panMode),
    onToggleOrbit: () => this.setOrbitMode(!this.orbitMode),
    onCycleOverlay: () => this.cycleOverlay(),
    onSelectOverlay: (mode) => this.selectOverlay(mode),
    onPowerBreakdown: () => powerBreakdown(this.city),
    onZoom: (dir) => {
      if (this.camera.walking) return;
      // One mouse-wheel notch towards or away from the map centre.
      this.camera.wheel(dir > 0 ? -120 : 120);
    },
    onCompactPanel: (panel) => this.onCompactPanel(panel),
    onRoomNameChange: (value) => saveLastRoomName(value),
    onQuality: (preset) => this.setQuality(preset),
    onRelaxed: (on) => this.applyLocal({ type: "relaxed", on }),
    onDemoBuddy: (on) => this.setDemoBuddy(on),
    onSave: () => {
      void this.saveCurrentCity();
    },
    onDelete: (code) => {
      void this.deleteSavedCity(code);
    },
    onRestoreBackup: (code) => this.restoreBackupCard(code),
    onBudget: (value) => this.setBudget(value),
    onGift: () => this.giveScholarship(),
    onRotate: () => this.rotateInspectedBuilding(),
    canBuildAgain: () => this.inspectedTool() !== null,
    onBuildAgain: () => this.buildAgain(),
    onLook: () => {
      if (this.focus !== "cell") return;
      if (this.city.services[this.selected] === ServiceKind.CityHall) this.atelier.show("flag");
      else this.openLook(this.selected);
    },
    onHire: (home, slot) => this.hire(home, slot),
    onHireAll: () => this.hireAll(this.selected),
    onTourismTrack: (home, slot, role) => this.setTourismTrack(home, slot, role),
    onTrade: (deal) => this.trade(deal),
    onLogistics: (action) => this.logisticsAction(action),
        onConstruction: (action) => this.constructionAction(action),
        onHouseUpgrade: (upgrade) => this.houseUpgradeAction(upgrade),
        onBlockedAction: (reason) => {
          playSfx("reject");
          this.flash(reason);
        },
        onSelectConstructionTool: () => this.setTool("construction"),
        onConnect: () => this.layWire(this.wireTo(this.selected ?? -1)),
        onFocusCell: (cell) => this.focusLogisticsDepot(cell),
    onSelectTruck: (id) => this.showTruckById(id),
    onFollowTruck: (id) => this.toggleFollowTruck(id),
    onFocusDepot: (cell) => this.focusLogisticsDepot(cell),
    onRetailPrice: (tier) => {
      if (this.selected < 0) return;
      this.setBudget(budgetForPriceTier(tier));
    },
    onOpenFamilyDirectory: () => {
      this.focus = null;
      this.hud.hideInspect();
      this.familyDir.update(this.city);
      this.familyDir.toggle(true);
    },
    onStartPlaneFlight: (kind, airportCell) => this.startPlaneFlight(kind, airportCell),
    onEnterMine: (mineCell) => this.enterMine(mineCell),
    onStartWakeboarding: (harborCell, role) => (role === "rider" && this.city.progress?.routes?.length ? this.routeCard.show() : this.startWakeboarding(harborCell, role)),
    onStartSurfing: (harborCell) => this.startSurfing(harborCell),
    onSkiTreat: (id) => {
      this.skiTreat = id;
      playSfx("click");
    },
    onSkate: (cell) => this.skateAt(cell),
    onSeaworld: () => this.enterSeaworld(),
    onTackleShop: (tab) => this.fishingUi.openShop(tab ?? "baits"),
    onDwelling: (cell, act) => this.homeAct(cell, act),
    onSkateBuild: (cell) => this.buildSkatepark(cell),
    onStartSnowboarding: (cell, rideLift, run) => this.startSnowboarding(cell, rideLift, undefined, run),
    onEnterSummitRestaurant: (cell) => {
      const r = summitRestaurantOf(this.city, cell) ?? summitRestaurantOf(this.city, liftOfSummit(this.city, cell));
      if (!r) return;
      this.exitSpecialModes({ closePark: true });
      if (this.walk.active) this.walk.exit();
      this.closeAllPanels();
      this.hud.hideInspect();
      this.focus = null;
      const at = restaurantWorld(r, SUMMIT_RESTAURANT.doorX, 3.3);
      // The station's +z looks down to the valley; walking yaw equal to it looks into the room
      if (this.commitWalkStart(at.x, at.z, r.yaw)) this.hud.setMenuOpen(false);
    },
    onSnowCannonMode: (mode: SnowCannonMode) => {
      if (this.selected < 0) return;
      this.setBudget(snowCannonBudgetForMode(mode));
    },
    onShapeRun: (cell, run) => this.shapeRun(cell, run),
    onPisteFunpark: (cell, run, action) => this.pisteFunpark(cell, run, action),
    onEditLift: (cell, mode) => this.editLift(cell, mode),
    onOpenLift: (cell) => this.showCell(cellCoords(this.city, cell)),
    onLiftStyle: (cell, style) => {
      const keepPiste = this.selected >= 0 && document.querySelector('input[aria-label="Pistenname"]') !== null;
      const selected = keepPiste ? this.selected : cell;
      this.applyLocal({ type: "liftStyle", index: cell, ...style });
      this.showCell(cellCoords(this.city, selected));
    },
    onLiftLight: (cell) => {
      if (this.city.services[cell] !== ServiceKind.SkiLift) return;
      this.applyLocal({ type: "liftLight", index: cell });
      playSfx("place");
      this.showCell(cellCoords(this.city, cell));
    },
    onFunpark: {
      preview: (tune) => { if (this.selected >= 0) this.view.previewFunpark(this.city, this.selected, tune); },
      save: (tune) => this.saveFunpark(tune),
      snap: () => {
        const joined = this.selected >= 0 ? snapFunpark(this.city, this.selected) : null;
        if (!joined) return;
        playSfx("place");
        this.saveFunpark(joined);
      },
    },
    onAllSnowCannons: (mode: SnowCannonMode) => {
      for (const index of cellsWith(this.city.services, ServiceKind.SnowCannon)) {
        if (snowCannonMode(this.city, index) !== mode) this.applyLocal({ type: "budget", index, value: snowCannonBudgetForMode(mode) });
      }
      if (this.focus === "cell" && this.selected >= 0) this.showCell(cellCoords(this.city, this.selected));
    },
    onSeaMap: () => this.sailAway(),
    onSelectHarborBoat: (boatId) => {
      const boat = this.seaBoat(boatId);
      if (!boat) return;
      this.hud.hideInspect();
      this.focus = null;
      this.camera.lookAt(boat.x, boat.z);
      this.seaPanel.show(boatId);
    },
    onCloseInspect: () => {
      this.focus = null;
      this.selectedTruckId = null;
      this.followTruckId = null;
      this.view.setSelectedTruck(null);
      this.hud.hideInspect();
      this.view.setSnowCannonRadius(null, null);
    },
  });

  private socket: RoomSocket | null = null;
  private mode: "single" | "multi" = "single";
  private playKind: "free" | "level" = "free";
  private levelId = 0;
  private levelStartedTick = 0;
  private levelSettled = false;
  private generation = 1;
  private tool: ToolId = "inspect";
  private fillMode: "rect" | "line" = "rect";
  private focus: "cell" | "truck" | null = null;
  private selected = -1;
  private selectedTruckId: number | null = null;
  private followTruckId: number | null = null;
  private playing = false;
  private lastSave = 0;
  private lastShipments: { cell: number; due: number; money: number; food: number }[] = [];
  private life!: CityLife;
  private cityFb!: CityFeedbackBoard;
  private familyDir!: FamilyDirectoryPanel;
  private orders!: OrderBoardView;
  private zooView!: ZooView;
  private wildlifeCard!: WildlifeCard;
  private lastWildlifeAlertTick = -1;
  private parkView!: ParkView;
  /** First-person walk through the city ("Zu Fuß"). */
  private walk!: WalkMode;
  private balloon!: BalloonRide;
  private plane!: PlaneFlight;
  private readonly pitbikeRide = new PitbikeRide();
  private readonly excavatorRide = new ExcavatorRide();
  private readonly wakeboardRide = new WakeboardRide();
  /** Coop partners on the water while this player does something else. */
  private readonly wakeWatch = new WakeboardRide();
  private wakeSeats: WakeSeats = emptyWakeSeats();
  private wakeBoat: WakeBoatPose | null = null;
  private wakeHarbor = -1;
  private canvasSize: CanvasSize | null = null;
  /** Height of the picture on the page. */
  private get tall(): number { return this.canvasSize?.height || this.canvas.clientHeight; }
  private readonly surfRide = new SurfRide();
  private nearAnimal: AnimalPlace | null = null;
  private readonly animalPhoto = new AnimalPhoto(() => { if (this.nearAnimal) this.shootAnimal(this.nearAnimal); });
  private readonly snowboardRide = new SnowboardRide();
  private readonly solids = new CitySolids(() => this.view.solidMeshes());
  private readonly skateRide = new SkateRide();
  private readonly waterRide = new WaterRide();
  /** Car, BMX or snowmobile, and the seat beside a friend. */
  private readonly landRide = new LandRide();
  private readonly landGuest = new LandGuestRide();
  private get landOn(): boolean { return this.landRide.active || this.landGuest.active; }
  private readonly trainRide = new TrainRide();
  private readonly trainBuilder = new TrainBuilder();
  /** Who drives which line by hand. */
  private readonly trainDrivers = new Map<number, string>();
  private readonly trainCard = new TrainCard({
    tracks: () => trainLines(this.city).map(trainTrack),
    books: (track) => lineBooks(this.city, track),
    taken: (id) => this.view.trains.driven.has(id),
    ride: (id, stop, drive) => this.rideTrain(id, stop, drive),
    edit: (id) => this.editTrain(id),
    drop: (id) => {
      if (!this.applyLocal({ type: "train", id, line: null }).ok) return;
      playSfx("demolish");
      this.flash("Die Linie ist abgerissen, ein Drittel des Geldes ist zurück.");
    },
    fly: (id) => {
      const line = trainLines(this.city).find((entry) => entry.id === id);
      if (!line) return;
      this.exitSpecialModes();
      const { x, z } = lineMiddle(line);
      this.camera.focusNear(x, z, 150, 0.8);
    },
  });
  private readonly wakeBuilder = new WakeBuilder();
  private readonly customRailBuilder = new CustomRailBuilder();
  private readonly routeCard = new RouteCard({
    routes: () => this.city.progress?.routes ?? [],
    ride: (route, role) => this.startWakeboarding(this.city.services.indexOf(ServiceKind.Harbor), role, undefined, route),
    edit: (route) => this.editRoute(route),
    drop: (id) => { if (this.applyLocal({ type: "route", id, route: null }).ok) playSfx("demolish"); },
    city: () => this.city,
    cable: (route, start) => this.startCable(route, start),
    newCable: () => this.editRoute(null, null, { speed: 1, price: CABLE_PRICE.start }),
    setup: (route, cable) => { if (this.applyLocal({ type: "route", id: route.id, route: { ...route, cable } }).ok) playSfx("click"); },
    mates: (route) => this.cableMates(route),
    fly: (route) => {
      this.exitSpecialModes();
      this.camera.focusNear(...routeMiddle(route.points), 0.7);
    },
  });
  private readonly festCard = new FestCard({
    city: () => this.city,
    start: (kind, x, z) => {
      const result = this.applyLocal({ type: "fest", kind, x, z });
      if (!result.ok) {
        this.flash(festProblem(this.city, kind, x, z) ?? "Das geht gerade nicht.");
        return false;
      }
      const fest = this.city.progress?.fests?.at(-1);
      if (fest && this.looksFromAbove) this.flyToFest(fest);
      this.flash(kind === "fire" ? "Das Lagerfeuer brennt. Setz dich dazu!" : `${FEST_INFO[kind].name}: Es geht los!`);
      return true;
    },
    stop: (id) => { this.applyLocal({ type: "festEnd", id }); },
    fly: (fest) => this.flyToFest(fest),
  });
  private readonly mateArrows = new MateArrows();
  private readonly miniMap = new MiniMap({
    city: () => (this.playing ? this.city : null),
    season: () => viewSeason(this.city.tick).id,
    me: () => {
      const e = this.camera.camera.matrixWorld.elements;
      const at = this.walk.active ? this.walk : this.camera.target;
      return { x: at.x, z: at.z, view: Math.atan2(-e[8]!, e[10]!) };
    },
    mates: () => (this.mode === "multi" ? this.peers.filter((peer) => peer.id !== this.playerId && peer.id !== DEMO_BUDDY_ID).map((peer) => {
      const pos = this.view.peerFigures.watch(peer.id)?.pos;
      return { x: pos?.x ?? peer.lookX, z: pos?.z ?? peer.lookZ, name: peer.name, color: `#${slotColor(peer.slot).toString(16).padStart(6, "0")}` };
    }) : []),
    homes: () => this.ownHomes.filter((home) => homeStands(this.city, home)).map((home) => {
      const { x, y } = cellCoords(this.city, home.cell);
      return { ...cellToWorld(this.city, x, y), name: HOME_KINDS[home.kind]!.name };
    }),
    goal: () => playSfx("click"),
  });
  /** Models of the ride that hide during a replay, and what they were before. */
  private readonly curtained = new Map<THREE.Object3D, boolean>();
  private readonly slowRide = new SlowRide();
  private readonly outsideVisibility = new OutsideVisibility();
  private slowWired = false;
  private replayCameraReset = false;
  private readonly wakePose: RidePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, trick: "", grinding: false, airborne: false, lookSeed: 1, gear: "surf" };
  private readonly replay = new RideReplay({
    figure: (pose) => {
      if (!pose) return this.view.removePeerFigure(REPLAY_ID);
      this.view.setPeerFigure({ ...pose, playerId: REPLAY_ID, name: "", board: sportGoals.worn, active: true }, this.ownAvatar() ?? null);
    },
    floor: (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y),
    curtain: (closed) => {
      this.view.peerFigures.nameless = closed;
      if (closed) return;
      for (const [model, seen] of this.curtained) model.visible = seen;
      this.curtained.clear();
    },
  });
  private readonly placeSigns = new PlaceSigns();
  /** Names above the homes of the players. */
  private readonly homeSigns = new PlaceSigns();
  private readonly photo = new PhotoMode({
    title: () => this.cityLabel(),
    shutter: () => {
      playSfx("shutter");
      this.pass.did("photo");
    },
    toggle: (on) => { this.view.peerFigures.nameless = on; },
    keep: async (image, text) => {
      const city = this.albumCity();
      if (!city) return "In dieser Stadt gibt es kein Album.";
      const answer = await albumCall(city, { image, text, by: this.hud.playerName() });
      return "why" in answer ? answer.why : null;
    },
    album: () => this.album.show(),
  });
  private readonly bell = new Bell();
  private readonly welcome = new Welcome({
    take: () => this.unpackGift(),
    closed: (giftLeft) => { if (giftLeft) this.bell.add({ key: "gift", icon: "gift", title: "Dein Tagesgeschenk wartet", text: "Antippen und auspacken", open: () => this.greet(true) }); },
  });
  private readonly pass: Passport = new Passport({
    key: () => (this.playing && this.profileId ? `${this.profileId}|${this.mode === "multi" ? this.room : this.activeCityId ?? ""}|${this.levelId}` : ""),
    got: () => this.city.progress?.passes?.find((pass) => pass.who === this.profileId)?.got ?? [],
    add: (id) => void this.applyLocal({ type: "stamp", who: this.profileId!, id }, true),
    stamped: (stamp, full) => {
      const coins = wallet.earn("goal", STAMP_COINS) + (full ? wallet.earn("rank", FULL_COINS) : 0);
      showStamp(stamp, this.pass.count, full, coins);
      this.paintPass();
      this.bell.add({ icon: "good", title: `Stempel: ${stamp.title}`, text: `${this.pass.count} von ${STAMPS.length} im Entdeckerpass`, open: () => this.passCard.show() });
    },
  });
  private readonly callLayer = new CallLayer();
  private readonly crewLayer = new CrewLayer();
  private followCrewId: number | null = null;
  private followCrewArmed = false;
  private readonly duty: Duty = new Duty({
    city: () => this.city,
    layer: this.callLayer,
    ride: this.landRide,
    camera: () => this.camera.camera,
    drive: (at, duty) => this.startLandRide("car", at, duty),
    send: (op) => this.applyLocal({ type: "call", call: op }, true).ok,
    pay: (amount) => wallet.earn("race", amount),
    flash: (text) => this.flash(text),
    tell: (cars) => { if (this.mode === "multi") this.socket?.emit("peer", { k: "v", cars: cars.map((car) => [car.x, car.z, car.yaw, car.kind]) }); },
    jailed: () => {
      const station = this.city.services.indexOf(ServiceKind.Police);
      this.landRide.stop(false);
      this.arrest(station);
    },
  });
  private leftCarsIn = 0;
  /** The own pickup while one is out on the motocross bike or on foot. */
  private readonly parked: ParkedTruck = new ParkedTruck({
    city: () => this.city,
    key: () => (this.playing ? `${this.mode}|${this.room}|${this.activeCityId}|${this.levelId}` : ""),
    scene: () => this.view.getScene(),
    me: () => (this.pitbikeRide.active ? { ...this.pitbikeRide.place, bike: true, speed: this.pitbikeRide.pose?.speed ?? 0 } : this.walk.active && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active ? { x: this.walk.x, z: this.walk.z, bike: false, speed: 0 } : null),
    drive: (spot, then) => this.startLandRide("car", { x: spot.x, z: spot.z, yaw: spot.yaw - Math.PI }, undefined, { model: spot.model, ...(then ? { then } : {}) }),
    bike: (at) => this.startCityPitbike(at),
    others: () => this.callLayer.trucks(),
    tell: (cars) => {
      this.leftTrucks = cars;
      return this.tellLeft();
    },
  });
  private leftTrucks: readonly ShownCar[] = [];
  /** Friends see the pickup at the roadside and the boat at the shore. */
  private tellLeft(): boolean {
    if (this.mode !== "multi" || this.duty.active || !this.netPeers.some((player) => !this.isSelfPlayer(player.id))) return false;
    const boat = this.boatVisit?.car;
    this.socket?.emit("peer", { k: "v", cars: [...this.leftTrucks, ...(boat ? [boat] : [])].map((car) => [car.x, car.z, car.yaw, car.kind]) });
    return true;
  }
  /** Getting out of and into the research boat, on the own island and on a visit. */
  private readonly boatVisit: BoatVisit = new BoatVisit({
    city: () => this.city,
    key: () => (this.playing ? `${this.mode}|${this.room}|${this.activeCityId}|${this.levelId}` : ""),
    scene: () => this.view.getScene(),
    water: (x, z) => SURF_WATER_Y + this.view.surfWaves.liftAt(x, z),
    avatar: () => this.ownAvatar() ?? defaultAvatarForSeed(this.myName()),
    driving: () => (this.waterRide.active && this.waterRide.body.kind === "boat" ? this.waterRide.body : null),
    onFoot: () => (this.walk.active && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active && !this.homeView?.active ? { x: this.walk.x, z: this.walk.z } : null),
    leave: () => {
      if (this.waterRide.active) this.waterRide.stop(false);
      if (this.walk.active) this.walk.exit();
      this.view.setWalking(true);
    },
    walk: (at) => {
      this.camera.endWalk();
      if (this.commitWalkStart(at.x, at.z, at.yaw)) this.hud.setMenuOpen(false);
    },
    drive: (at) => {
      this.camera.endWalk();
      this.startWaterRide("boat", at, at.yaw);
    },
    look: (x, y, z, yaw, pitch) => this.camera.setWalkPose(x, y, z, yaw, pitch, this.camera.camera.aspect < 0.8 ? 66 : 50),
    sound: (name) => playSfx(name),
    tell: () => this.tellLeft(),
    changed: () => this.paintGuestBar(),
  });

  /** On a visit: in front of the island, at the wheel of the own boat. */
  private arriveByBoat = false;
  private startVisit(): void {
    this.view.surfWaves.sync(this.city);
    const sea = boatWater(this.city, this.view.surfWaves);
    const at = arrivalSpot(this.city, (x, z) => sea.free(x, z), SURF_WATER_Y);
    if (at) this.startWaterRide("boat", at, at.yaw);
  }
  private giftAt = 0;
  private readonly callCard: CallCard = new CallCard({
    list: () => this.city.progress?.calls?.list ?? [],
    left: (call) => { const s = Math.max(0, Math.round((call.until - this.city.tick) / 2)); return s >= 90 ? `${Math.round(s / 60)} Minuten` : `${s} Sekunden`; },
    problem: (kind) => (kind === "rescue" && !this.city.services.includes(ServiceKind.Clinic) ? "Dafür braucht die Stadt eine Klinik." : null),
    take: (call) => { if (!this.duty.take(call)) this.flash("Dorthin führt keine Straße."); },
    start: (kind) => this.startDuty(kind),
    crew: (call) => this.crewLayer.has(this.city, call) && this.duty.callId !== call.id,
    follow: (call) => this.followCrew(call.id),
    look: (call) => {
      const { x, y } = cellCoords(this.city, call.cell);
      const at = cellToWorld(this.city, x, y);
      if (!this.looksFromAbove) this.exitSpecialModes({ closePark: true });
      this.camera.focusNear(at.x, at.z, 46, 1);
    },
  });
  private callsSeen = new Set<number>();
  private readonly tour = new CityTour();
  private tourCover: (() => void) | null = null;
  private callEnd = 0;
  private fledAt = -1e9;
  private passShown = -1;
  /** The passport's own button beside the picture, until it is full. */
  private paintPass(): void {
    const chip = document.querySelector<HTMLElement>("#pass-chip");
    if (!chip) return;
    const { count } = this.pass;
    if (count === this.passShown) return;
    this.passShown = count;
    chip.hidden = count === STAMPS.length;
    chip.querySelector("b")!.textContent = `${count}/${STAMPS.length}`;
    chip.setAttribute("aria-label", `Entdeckerpass, ${count} von ${STAMPS.length} Stempeln`);
  }
  private readonly passCard = new PassportCard(this.pass, (id) => this.tryOut(id));
  private passAt = 0;
  /** When this city may greet; 0 = done. */
  private greetAt = 0;
  private leftAt = 0;
  private readonly album = new AlbumCard({ city: () => this.albumCity(), name: () => this.cityLabel(), shoot: () => this.openPhoto() });
  private readonly painter = new Painter();
  private readonly atelier = new Atelier(this.painter, {
    city: () => this.albumCity(),
    me: () => this.hud.playerName(),
    worn: (kind) => {
      if (kind === "tag") return this.graffiti.here?.art ?? "";
      const look = this.ownAvatar();
      if (kind === "flag") return this.city.progress?.flag ?? "";
      return kind === "shirt" ? look?.artShirt ?? "" : wornEverywhere(OWN_BOARD) ? look?.artBoard ?? "" : "";
    },
    wall: () => {
      const old = this.graffiti.here;
      return this.walk.active && (old || this.graffiti.wall) ? { old } : null;
    },
    scrub: () => this.scrubWall(),
    use: (kind, id) => {
      if (kind === "tag") {
        if (!id) this.scrubWall();
        else if (this.walk.active && this.graffiti.start(id)) this.walk.offer("Aufhören", "spray");
        else return this.flash("Geh zu Fuß nah an eine Hauswand, dann kannst du sprühen.");
        this.atelier.close();
        return;
      }
      playSfx("place");
      if (kind === "flag") {
        this.applyLocal({ type: "flag", art: id || null }, true);
        return;
      }
      const look = { ...(this.ownAvatar() ?? defaultAvatarForSeed(this.myName())) };
      delete look.sticker;
      if (kind === "shirt") look.artShirt = id || undefined;
      else if (id) look.artBoard = id;
      this.updateCurrentProfileAvatar(look);
      if (kind === "board") {
        myArt.board = look.artBoard ?? "";
        wearEverywhere(id ? OWN_BOARD : 0);
      }
    },
    cloth: () => avatarShirtHex(this.ownAvatar() ?? defaultAvatarForSeed(this.myName())),
  });
  private readonly roadCard = new RoadCard({
    read: (cell) => this.city.progress?.roads?.[cell] ?? 0,
    stands: (cell) => canStyleRoad(this.city, cell),
    street: (cell) => streetOf(this.city, cell),
    square: (cell) => squareOf(this.city, cell),
    save: (cells, style) => { if (this.applyLocal({ type: "roadStyle", cells, style }).ok) playSfx("toggle"); },
    closed: () => { delete document.body.dataset.looks; },
  });
  private readonly lookCard = new LookCard({
    read: (cell) => this.city.progress?.looks?.[cell],
    stands: (cell) => this.playing && canLook(this.city, cell),
    save: (cell, look) => {
      playSfx("place");
      this.applyLocal({ type: "look", cells: [cell], look }, true);
    },
    share: (cell, look) => {
      const cells = this.lookNeighbours(cell);
      if (cells.length === 0) return 0;
      playSfx("place");
      // Paint only: every house keeps the shape it has
      const shapes = new Map<number, number[]>();
      for (const at of cells) {
        const form = look.form ?? Number(modelForZone(this.city.zones[at], this.city.levels[at], at, this.city)?.key.split("~")[1] ?? 0);
        shapes.set(form, [...(shapes.get(form) ?? []), at]);
      }
      let count = 0;
      for (const [form, group] of shapes) count += this.applyLocal({ type: "look", cells: group, look: { ...look, form } }, true).applied.length;
      return count;
    },
    closed: () => { delete document.body.dataset.looks; },
  });
  private readonly placesCard = new PlacesCard({
    list: () => this.city.progress?.places ?? [],
    here: () => ({ x: this.camera.target.x, z: this.camera.target.z, kind: 0 }),
    fly: (place) => this.flyToPlace(place),
    save: (id, name, kind, at) => {
      const list = this.city.progress?.places ?? [];
      const old = list.find((entry) => entry.id === id);
      const { x, z } = at ?? old ?? this.camera.target;
      const view: Place["view"] = kind === 0 ? old?.view ?? [this.camera.distance, this.camera.polar, this.camera.azimuth] : undefined;
      const key = id ?? freePlaceId(list);
      const place = cleanPlace({ id: key, name, kind, x, z, ...(view ? { view } : {}) });
      if (!place || !this.applyLocal({ type: "place", id: key, place }).ok) {
        this.flash(list.length >= PLACES_MAX ? "Mehr Orte passen nicht auf die Karte." : "Dieser Name geht nicht.");
        return false;
      }
      playSfx("click");
      return true;
    },
    drop: (id) => { this.applyLocal({ type: "place", id, place: null }); },
  });
  private readonly skateBuilder = new SkateBuilder();
  private readonly runBuilder = new RunBuilder();
  private readonly liftBuilder = new LiftBuilder();
  private tfBrushSize: TerrainBrushSize = "medium";
  private tfMaterial: TerrainMaterialId = 2;
  private tfDragging = false;
  /** The card "Landschaft" goes on with this one. */
  private lastBrush: ToolId = "tf_raise";
  private tfFlattenY: number | undefined = undefined;
  private tfLastAt = 0;
  private tfBar: HTMLDivElement | null = null;
  private walkStart!: WalkStartBanner;
  // 0.139 Forschungsboot & Tauchen
  private readonly seaLayer = new SeaLayer();
  private seaPanel!: SeaPanel;
  private dive: DiveScene | null = null;
  private diveWalk!: WalkMode;
  private diveBoat = -1;
  /** Own boat that takes the catch while diving along at a friend's, −1 without one. */
  private diveInto = -1;
  private diveHud: HTMLElement | null = null;
  private diveStreak = 0;
  private diveStreakUntil = 0;
  private diveCatchPopTimer = 0;
  private rightDownAt: { x: number; y: number } | null = null;
  private autoDiveBar: HTMLElement | null = null;
  private autoDiveTextEl: HTMLElement | null = null;
  private pendingAutoDive: { boatId: number; x: number; z: number } | null = null;
  private diveHudRefs: {
    depth: HTMLElement;
    hold: HTMLElement;
    boatDist: HTMLElement;
    arrow: HTMLElement;
    reload: HTMLElement;
    lock: HTMLElement | null;
    toast: HTMLElement;
    lastArrow: string;
    lastReloadVar: string;
    lastHitFlash: string;
    lastDepthVar: string;
    lastLockText: string;
    lastLockVisible: boolean;
    lastLockMonster: boolean;
    lastShark: boolean;
    lastMonster: boolean;
    lastReady: boolean;
    lastLocked: boolean;
    lastMonsterLock: boolean;
  } | null = null;
  private diveExposure = 1;
  private diveToastUntil = 0;
  private diveExitNote = "";
  private diveEdgeNote = 0;
  private mineScene: MineScene | null = null;
  private seaworld: SeaworldView | null = null;
  /** Trips to the islands nearby (experiment). */
  private voyage: VoyageView | null = null;
  private homeView: HomeView | null = null;
  private radar: SonarRadar | null = null;
  private seaworldExposure = 1;
  /** Fish on their way: the camera flies to the Meereswelt first. */
  private moveIn = 0;
  private mineCell = -1;
  private mineHud: HTMLElement | null = null;
  private mineHudRefs: {
    loc: HTMLElement | null;
    passages: HTMLElement | null;
    steel: HTMLElement | null;
    funds: HTMLElement | null;
    blastBanner: HTMLElement | null;
    blastTime: HTMLElement | null;
    blastBtn: HTMLButtonElement | null;
    blastLabel: HTMLElement | null;
    blastMeta: HTMLElement | null;
    assistBtn: HTMLButtonElement | null;
    assistTarget: HTMLElement | null;
    assistCombo: HTMLElement | null;
    matBtns: Map<MineMaterial, { btn: HTMLElement; bar: HTMLElement | null; lastPct: number; lastTargeted: boolean }>;
    lastLoc: string;
    lastPassages: string;
    lastSteel: number;
    lastFunds: number;
    lastBlastVisible: boolean;
    lastBlastTime: string;
    lastBlastBtnVisible: boolean;
    lastBlastBtnId: number;
    lastBlastCost: number;
    lastAssistVisible: boolean;
    lastAssistTarget: string;
    lastCombo: number;
    load: HTMLElement | null;
    lastLoad: number;
  } | null = null;
  private mineNearbyWallId = -1;
  private mineDiscoverTimer: number | null = null;
  private mineExposure = 1;
  private mineSessionSteel = 0;
  private mineSessionFunds = 0;
  private mineDrag: { id: number; x: number; y: number; startX: number; startY: number; moved: boolean } | null = null;
  private mineCleanup: (() => void) | null = null;
  private lastAudioScene = 0;
  private lastStats: SimMeta["stats"] | null = null;
  private building = false;
  private anchor: { x: number; y: number } | null = null;
  private readonly painted = new Set<number>();
  private stroke: number[] = [];
  private readonly denied = new Set<number>();
  private lockSig = "";
  private playerId = "";
  private readonly clientId = loadOrCreateClientId(sessionStorage, () => crypto.randomUUID());
  private profileId: string | null = null;
  private lobbyBusy = false;
  private lobbyLoadGen = 0;
  private lobbyLoadTimer = 0;
  private room = "";
  private activeCityId: string | null = null;
  private joinIntent: { room: string; name: string; level?: number; guest?: boolean; helper?: boolean } | null = null;
  /** 0.141.1: room code of the city being opened, known before the join reply (early island outline). */
  private pendingVoyageId = "";
  private voyageKey = "";
  private joinRetries = 0;
  private lastRoomCodes: string[] = [];
  private lastRooms: { code: string; players: number; population?: number }[] = [];
  private lobbyRoomMeta = new Map<string, { population: number; funds: number; tick?: number }>();
  /** Cities whose local copy must not be uploaded this session (left coop, or server said stale/forbidden). */
  private readonly serverSyncBlocked = new Set<string>();
  /**
   * False from joining a coop room until its first city state arrives (and after a join that
   * never delivered one). Until then the in-memory city is NOT the saved city and must never
   * be written to a slot.
   */
  private cityReady = true;
  /** 0.138.1: next publish of a freshly loaded city plays the build-up wave and camera ease. */
  private waveNext = false;
  private camIntro: { t0: number; fromD: number; toD: number; fromP: number; toP: number } | null = null;
  private lastGuardWarn = 0;
  /** Uploads run one after another so each one carries the rev the previous one returned. */
  private pushQueue: Promise<unknown> = Promise.resolve();
  private cloudStatus: CloudStatus = "busy";
  /** On foot: what stands right in front. */
  private offer: { cell: number; act: "up" | "down" | "open" | "skate" | "home" | "wall" | "talk" | "ferris" | "pier_jump"; mid?: { x: number; z: number }; wheel?: PierWheel; splash?: { x: number; z: number } } | null = null;
  private pierWheel!: PierWheelRide;
  private readonly fishingMode = new FishingMode();
  private readonly huntingStore = new InMemoryHuntingStore();
  private readonly huntingSim = new HuntingSim(this.huntingStore);
  private huntActive = false;
  private huntScoped = false;
  private huntSneaking = false;
  private huntShotCooldown = 0;
  private huntShotJustFired = false;
  private huntStandDeck: { cell: number; x: number; z: number; deckY: number } | null = null;
  private readonly huntingUi = new HuntingUi({
    onFire: () => this.fireHuntingShot(),
    onToggleScope: () => this.toggleHuntScope(),
    onToggleSneak: () => this.toggleHuntSneak(),
    onCycleWeapon: () => this.cycleHuntWeapon(),
    onUseLure: () => this.useHuntLure(),
    onToggleDog: () => this.toggleHuntDog(),
    onToggleStand: () => { this.toggleHuntStand(); },
    onBuyGear: (id) => this.buyHuntGear(id),
    onEquipGear: (id) => this.equipHuntGear(id),
    getShopSnapshot: () => ({
      coins: wallet.coins,
      owned: this.huntingStore.getOwnedGear(),
      weaponId: this.huntingStore.getWeaponId(),
      scopeId: this.huntingStore.getScopeId(),
      lureId: this.huntingStore.getLureId(),
      camoId: this.huntingStore.getCamoId(),
      records: this.huntingStore.getRecords(),
      totalCaught: this.huntingStore.getTotalCaught(),
      hasButcher: this.city.services.includes(ServiceKind.Butcher),
      jobs: this.huntingStore.getForesterJobs(),
      boarRaidActive: this.huntingSim.boarRaid.active,
      boarRaidLeft: this.huntingSim.boarRaid.boarIds.length,
    }),
    onAimDelta: (dx, dy) => this.walk.nudgeLook(dx, dy),
    onAimDrag: (dx, dy) => this.walk.dragLook(dx, dy),
  });
  private pendingFishSpot: { origin: FishingOrigin; targetX: number; targetZ: number; depth: number } | null = null;
  private readonly fishingUi = new FishingUi({
    getState: () => this.city.progress?.fishing,
    hasTackleShop: () => this.city.services.includes(ServiceKind.TackleShop),
    onBuyBait: (baitId) => {
      const res = wallet.buy(baitId);
      if (res === "ok" || res === "owned") {
        this.applyLocal({ type: "fishing", op: "buy", bait: baitId });
        this.flash("Köder gekauft! Du kannst ihn vor jedem Wurf auswählen.");
        return true;
      }
      if (res === "poor") this.flash("Nicht genug Taler für diesen Köder.");
      return false;
    },
    onCastWithBait: (baitId) => this.startFishingCast(baitId),
    onRecast: (baitId) => this.fishingMode.recast(baitId, this.city.progress?.fishing?.total ?? 0),
    onOpenBaitPicker: () => {
      if (this.pendingFishSpot) this.fishingUi.openBaitPicker(this.pendingFishSpot.origin);
    },
    onReelHeld: (held) => this.fishingMode.setReelHeld(held),
    onReelTap: () => this.fishingMode.tapReel(),
    onExit: () => this.exitFishing(),
  });
  private pierDraft: { startX: number; startZ: number; endX: number; endZ: number; forcedDir?: number; heightC: number; plan: PierPlan; dragging: boolean; pointerId: number } | null = null;
  /** What lay there before the finger came down; a second finger brings it back. */
  private pierBefore: typeof this.pierDraft = null;
  private pierHeightC = 0;
  private pierDragFrame = 0;
  private pierDragPoint: { x: number; y: number } | null = null;
  private wasOnPier = false;
  private pierBoardBar: HTMLElement | null = null;
  private pierBoardHint: HTMLElement | null = null;
  private pierBoardBtn: HTMLButtonElement | null = null;
  private pierCavemanBtn: HTMLButtonElement | null = null;
  private offerWait = 0;
  /** From the ski bar, for the next runs. */
  private skiTreat: SkiTreat | null = null;
  private shop!: Shop;
  private readonly sharedCities = new Set<string>();
  /** The profile and its cities on the server, so they are there on every device. */
  private readonly cloud = new CloudProfile(localStorage, {
    changed: () => this.cloudChanged(),
    status: (status, profileId) => {
      if (profileId !== this.profileId) return;
      this.cloudStatus = status;
      this.paintCloud();
    },
    inUse: () => (this.playing ? this.activeCityId : null),
    shared: (id) => this.lastRoomCodes.includes(id),
    post: (path, body) => fetch(apiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then((response) => response.json() as Promise<unknown>),
  });
  private overlays = loadOverlays();
  /** 0.211: Step 1 of 2-point chairlift placement (valley station cell index). */
  private skiLiftFirstCell: number | null = null;
  /** 0.222: both stations of the lift being placed; each can be moved until it is built. */
  private liftPair: { valley: number; summit: number } | null = null;
  /** New lift waiting for its piste draft to be shaped before it is built. */
  private liftPisteDraft: { valley: number; summit: number; model: number } | null = null;
  /** The station that a tap or drag moves. */
  private liftEnd: "valley" | "summit" = "valley";
  /** The new lift branches off at this intermediate station: only its far end is chosen, the near one docks by itself. */
  private liftBranch: LiftMid | null = null;
  /** A station under the finger; dx/dy: from the finger to the station's foot, in pixels. */
  private liftDrag: { id: number; dx: number; dy: number; moved: boolean } | null = null;
  /** Chosen lift (index into LIFT_MODELS); stays for the next one. */
  private liftModel = 0;
  private strokeComplete = true;
  private erasing = false;
  private hoverCell: { x: number; y: number } | null = null;
  private statusUntil = 0;
  private lastFrame = performance.now();
  private lastLook = 0;
  private lastDoing = "";
  private lastFocus = "";
  private lastRideId = -2;
  private lastRideSeat = -2;
  private playerSlot = 0;
  private briefOpen = true;
  private rosterOpen = false;
  private lastPing = -1e9;
  private chatOpen = false;
  private peers: PublicPlayer[] = [];
  private followId: string | null = null;
  private voyageTick = 0;
  private followStopArmed = false;
  private readonly peerGhosts = new Map<string, { cells: number[]; slot: number; at: number }>();
  private peerGhostKey = "";
  private peerGhostAt = 0;
  private peerGhostPaintAt = 0;
  private peerGhostDirty = false;
  private lastReactAt = 0;
  private lastMilestoneAt = 0;
  /** Real socket peers (without the local Testgast). */
  private netPeers: PublicPlayer[] = [];
  private readonly peerPresence = new PeerPresence();
  private presenceTickAt = 0;
  private presenceHeartbeatAt = 0;
  private ownPoseSentAt = -Infinity;
  private readonly demoBuddy = new DemoBuddy();
  private lastDemoPaint = 0;
  private rosterSig = "";
  private chatLog: ChatMessage[] = [];
  private chatUnread = 0;
  private panMode = false;
  private orbitMode = false;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** Two-finger gesture (incremental pinch/twist/tilt/pan, shared with the park). */
  private readonly twoFinger = new TwoFingerTracker();
  private readonly touchPoints: TouchPoint[] = [];
  private pinched = false;
  private inspectDown: { x: number; y: number } | null = null;
  /**
   * 0.139.2: where the current single-pointer gesture started on the map (null = not on the map).
   * Tap vs. drag is judged from this gesture only — camera.didDrag() stays true after an earlier
   * finger pan in Lupe mode (inspect never calls camera.begin on pointerdown), which made every
   * later boat tap fall through to the tile selection.
   */
  private tapDownAt: { x: number; y: number; id: number } | null = null;
  private tapMovedFar = false;
  /** 0.140: long-press move of a city building (finger / mouse still down). */
  private cityMove: { id: number; from: number; to: number } | null = null;
  /** 0.198: Unified single-placement preview & confirmation controller (shared with Erlebnispark). */
  private cityPlacement = new PlacementController<{ x: number; y: number }>();
  private cityConfirmBar: BuildConfirmBar | null = null;
  /** 0.198: Latest 3D ray pick hit (building volume vs terrain) for inspect prioritization. */
  private lastPickHit: CityPickHit | null = null;
  /** Cells other co-op players hold right now (their strokes / moves). */
  private foreignLocks = new Set<number>();
  private lastCursor = 0;
  private readonly remoteCursors = new Map<string, { name: string; x: number; z: number; at?: number }>();
  private readonly cursorNdc = new THREE.Vector3();
  private peerCursorsPainted = false;
  private lastBuildTap = 0;
  /** 0.174: Active city build-mode bar (above bottom dock, never touches #topbar) & subtle 6s Undo pill. */
  private buildModeBar!: HTMLElement;
  private undoPill!: HTMLButtonElement;
  private undoTimer: number | null = null;
  private lastUndo: UndoEntry | null = null;
  /** Quarter turns chosen with R before the click, while building without asking. */
  private buildTurn = 0;
  private lastLookTap = 0;
  private lastLookCell = -1;
  /** Compact HUD: long-press opens a Zu Fuß context menu. */
  /** Long press or right click on the map. */
  private readonly wheel = new ActionWheel(() => playSfx("click"));
  private readonly signals = new SignalLayer(() => playSfx("firework"));
  private readonly raceLayer = new RaceLayer(nameSign);
  private readonly raceBuilder = new RaceBuilder();
  private races!: RaceDirector;
  /** Invitation to a race that is about to start. */
  private raceCall: { text: string; join: () => void; until: number } | null = null;
  private readonly searchBox = new SearchBox({
    collect: () => this.searchable(),
    people: () => personHits(this.city, this.camera.target),
    pick: (hit) => this.searched(hit),
    sound: () => playSfx("click"),
    touch: () => window.matchMedia("(pointer: coarse)").matches,
  });
  /** Last call of a friend, offered as "Hinfliegen". */
  private called: { name: string; x: number; z: number; at: number } | null = null;
  private signalAt = -1e6;
  private walkHoldTimer = 0;
  private walkHoldId = -1;
  private walkHoldX = 0;
  private walkHoldY = 0;
  private walkHoldCell: { x: number; y: number } | null = null;
  /** Swallow the click/inspect that would follow a long-press menu open. */
  private walkMenuArmed = false;
  private buildCursorOn = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    // 0.138: browser offline → show the connection sign at once (the socket notices only after its ping timeout).
    window.addEventListener("offline", () => { if (this.mode === "multi") setNetLost(true, () => { if (this.socket && !this.socket.connected) this.socket.connect(); }); });
    window.addEventListener("online", () => { if (this.socket?.connected) setNetLost(false); });
    this.camera = new RtsCamera();
    this.camera.heightAt = (x, z) => Math.max(0, sampleLiveTerrainHeight(this.city, x, z));
    this.camera.roofAt = (x, z) => this.cameraFloor(x, z);
    this.view = new CityRenderer(canvas);
    this.worker = new Worker(new URL("../sim/sim.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (event: MessageEvent<TickMessage>) => {
      if (event.data.t === "tick") this.onTick(event.data);
    };
    // 0.137: Zeitleiste. Koop: the server owns the room speed; solo: the worker steps faster/slower.
    setSpeedRequester((speed) => {
      if (this.mode === "multi" && this.socket) {
        this.socket.emit("speed", { speed });
        return;
      }
      setLocalSpeed(speed);
      this.worker.postMessage({ t: "speed", speed });
    });
    mountTimeBar((text) => this.flash(text));
    const waveDebugHooks = {
      getConfig: () => this.view.surfWaves.debug.config,
      setConfig: (patch: Partial<WaveDebugConfig>) => {
        this.view.surfWaves.debug.setConfig(patch);
        paintWaveDebugUi();
        paintDevMenu();
      },
      toggleAll: (on: boolean) => {
        this.view.surfWaves.debug.toggleAll(on);
        paintWaveDebugUi();
        paintDevMenu();
      },
      clearBuoys: () => {
        this.view.surfWaves.debug.clearCustomBuoys();
        paintWaveDebugUi();
        paintDevMenu();
      },
      readout: () => this.view.surfWaves.debug.readout(this.waveInView()),
    };
    mountWaveDebugUi(waveDebugHooks);
    let buoyDown: { x: number; y: number; id: number } | null = null;
    this.canvas.addEventListener("pointerdown", (ev) => {
      if (!this.view.surfWaves.debug.config.placeBuoy || ev.button !== 0) { buoyDown = null; return; }
      buoyDown = { x: ev.clientX, y: ev.clientY, id: ev.pointerId };
    }, { capture: true });
    this.canvas.addEventListener("pointerup", (ev) => {
      if (!buoyDown || buoyDown.id !== ev.pointerId || !this.view.surfWaves.debug.config.placeBuoy) return;
      const moved = Math.hypot(ev.clientX - buoyDown.x, ev.clientY - buoyDown.y);
      buoyDown = null;
      if (moved > 12) return;
      const pt = this.pickWorldPoint(ev.clientX, ev.clientY, true);
      if (!pt) return;
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      const count = this.view.surfWaves.debug.addCustomBuoy(pt.x, pt.z);
      this.hud.hideInspect();
      paintWaveDebugUi();
      paintDevMenu();
      this.flash(`Boje #${count} gesetzt.`);
    }, { capture: true });
    mountDevMenu({
      stats: () => this.devStats(),
      money: () => this.devMoney(),
      coins: () => (wallet.dev(DEV_COINS) ? `+${DEV_COINS} Taler.` : "Dafür brauchst du ein Profil."),
      cameraInfo: () => this.devCameraInfo(),
      resetCamera: () => this.devResetCamera(),
      tune: (next) => this.shareTune(next),
      sendWave: () => this.sendWave(),
      wave: () => {
        const sim = this.waveInView();
        return sim ? { reef: sim.spot.style.name, metres: sim.metres } : null;
      },
      waveDebug: waveDebugHooks,
      triggerStorm: () => {
        this.storm.beginWarning("storm", 5);
        this.flash("Sturmwarnung! Bewohner suchen Schutz, gleich zieht der Sturm auf.");
        return "Sturmwarnung ausgelöst (5 s Vorwarnzeit).";
      },
      triggerTornado: () => {
        this.storm.beginWarning("tornado", 4);
        this.flash("Tornadowarnung! Bewohner suchen Schutz – ein Wirbelsturm zieht auf!");
        return "Tornado ausgelöst (4 s Vorwarnzeit).";
      },
      stopStorm: () => {
        this.storm.stop();
        this.view.setStorm(this.storm.snapshot());
        this.paintStormPill();
        return "Unwetter beendet.";
      },
    });
    this.initBuildModeUi();
    this.initTerraformBar();
    new MutationObserver(() => this.paintHave()).observe(document.body, { attributes: true, attributeFilter: ["data-menu"] });
    this.life = new CityLife({
      choose: (event, option) => {
        playSfx("cash");
        this.applyLocal({ type: "choose", event, option });
        if (event === "storm") {
          this.storm.startActive("storm", option === 0);
        } else if (event === "tornado") {
          this.storm.startActive("tornado", option === 0);
        }
      },
      sound: (cue) => playSfx(cue),
      pickTool: (tool) => {
        this.hud.setMenuOpen(true);
        this.setTool(tool);
      },
      staffCity: () => this.hireAll(-1),
      have: () => {
        const cells = this.buildingCells();
        return BUILD_MENU.map((category) => ({
          label: category.label,
          items: category.items.flatMap((item) => (cells.has(item.tool) ? [{ tool: item.tool as string, name: item.name, count: cells.get(item.tool)!.length }] : [])),
        })).filter((group) => group.items.length > 0);
      },
      goTo: (tool) => this.goToBuilding(tool as ToolId),
      note: (note) => this.bell.add(note),
      busy: () => !this.cityHudShown(),
      locks: (locks) => this.hud.setLockedTools(locks),
      opened: () => {
        this.cityFb?.toggle(false);
        this.familyDir?.toggle(false);
        this.orders?.toggle(false);
        this.zooView?.hide();
        this.parkView?.hideGate();
        this.focus = null;
        this.hud.hideInspect();
        this.setRosterOpen(false);
        this.setChatOpen(false);
        this.setBriefOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
    });
    // On the phone the menu opens on top of the map: whatever lay there closes first.
    document.querySelector("#open-photo")?.addEventListener("click", () => this.openPhoto());
    document.querySelector("#open-places")?.addEventListener("click", () => this.placesCard.show());
    document.querySelector("#top-menu")?.addEventListener("click", () => {
      if (!isCompactHud()) return;
      this.onCompactPanel("menu");
      this.hud.setMenuOpen(false);
    });
    this.familyDir = new FamilyDirectoryPanel({
      sound: (cue) => playSfx(cue),
      focusCell: (cell) => this.focusLogisticsDepot(cell),
      opened: () => {
        this.focus = null;
        this.hud.hideInspect();
        this.life?.toggle(false);
        this.orders?.toggle(false);
        this.cityFb?.toggle(false);
        this.setBriefOpen(false);
        this.setRosterOpen(false);
        this.setChatOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
    });
    const bugs = new BugReporter({ playerName: () => this.myName(), scene: () => this.bugScene() });
    document.querySelector("#open-search")?.addEventListener("click", () => {
      playSfx("click");
      this.searchBox.show();
    });
    document.querySelector("#open-bug")?.addEventListener("click", () => void bugs.open());
    this.cityFb = new CityFeedbackBoard({
      sound: (cue) => playSfx(cue),
      locate: (target) => this.locateCityFeedback(target),
      opened: () => {
        this.life.toggle(false);
        this.orders?.toggle(false);
        this.zooView?.hide();
        this.parkView?.hideGate();
        this.focus = null;
        this.hud.hideInspect();
        this.setRosterOpen(false);
        this.setChatOpen(false);
        this.setBriefOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
    });
    this.orders = new OrderBoardView({
      order: (slot, id, action) => this.applyLocal({ type: "order", slot, id, action }),
      sound: (cue) => playSfx(cue),
      opened: () => {
        this.life.toggle(false);
        this.cityFb?.toggle(false);
        this.familyDir?.toggle(false);
        this.zooView?.hide();
        this.parkView?.hideGate();
        this.focus = null;
        this.hud.hideInspect();
        this.setRosterOpen(false);
        this.setChatOpen(false);
        this.setBriefOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
    });
    this.wildlifeCard = new WildlifeCard({
      onAction: (id, action) => {
        playSfx("click");
        this.applyLocal({ type: "wildlife", id, action });
        this.wildlifeCard.sync(this.city, false);
      },
      onFocusAnimal: (animal: WildAnimalState) => {
        const pos = this.view.wildAnimalWorldPos(animal.id);
        if (pos) this.camera.focusNear(pos.x, pos.z);
        else this.camera.focusNear((animal.x - this.city.width / 2) * CELL_SIZE, (animal.y - this.city.height / 2) * CELL_SIZE);
        this.view.setSelectedWildAnimal(animal.id);
      },
      onClose: () => {
        this.view.setSelectedWildAnimal(null);
      },
    });
    this.zooView = new ZooView({
      command: (zoo) => this.applyLocal({ type: "zoo", zoo }),
      sound: (cue) => playSfx(cue),
      flash: (text) => this.flash(text),
      opened: () => {
        this.life.toggle(false);
        this.cityFb?.toggle(false);
        this.familyDir?.toggle(false);
        this.orders.toggle(false);
        this.focus = null;
        this.hud.hideInspect();
        this.setRosterOpen(false);
        this.setChatOpen(false);
        this.setBriefOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
      closed: () => {
        this.selected = -1;
      this.view.setSnowCannonRadius(null, null);
      },
    });
    useDrawnSolids((city, x, z) => (city === this.view.shownCity() ? (this.parked.covers(x, z) || this.solids.at(x, z)) : undefined));
    this.walk = new WalkMode({
      eye: WALK_EYE,
      speed: CITY_WALK_SPEED,
      canvas: () => this.canvas,
      blocked: (x, z) => cityBlocked(this.city, x, z),
      groundY: (x, z) => (this.huntStandDeck ? this.huntStandDeck.deckY : streetY(this.city, x, z)),
      footing: (x, z) => this.footing(x, z),
      pose: (x, y, z, yaw, pitch) => {
        this.view.setWalking(true);
        // In a talk the camera comes closer
        const wide = this.camera.camera.aspect < 0.8 ? 78 : 70;
        const scopeFov = HUNTING_SCOPE_BY_ID[this.huntingStore.getScopeId()].fov;
        const fov = this.huntActive && this.huntScoped ? scopeFov : this.talkNear > 0.01 ? wide * (1 - 0.34 * this.talkNear) : undefined;
        this.camera.setWalkPose(x, y, z, yaw, pitch, fov);
      },
      rescue: (x, z) => cityStart(this.city, x, z),
      parkour: {
        ground: (x, z) => {
          const y = streetY(this.city, x, z);
          return y < TERRAIN_WATER_LEVEL ? TERRAIN_WATER_LEVEL : y;
        },
        top: (x, z) => (insideSummitRestaurant(this.city, x, z) ? -Infinity : this.solids.roofAt(x, z)),
        blocked: (x, z) => cityPointBlocked(this.city, x, z),
        water: (x, z) => {
          const cell = worldToCell(this.city, x, z);
          if (!cell) return true;
          const index = cellIndex(this.city, cell.x, cell.y);
          if (pierDeckY(this.city, x, z) !== null) return false;
          return isWater(this.city, index) && !isBridge(this.city, index);
        },
      },
      camera: () => this.camera.camera,
      onShow: (x, z) => this.view.applaud(x, z),
      pick: (clientX, clientY) => this.walkAct(clientX, clientY),
      escape: () => this.walkEscape(),
      onCallPitbike: () => this.callVehicle(),
      body: () => ({ parent: this.view.stage, avatar: this.ownAvatar() ?? defaultAvatarForSeed(this.myName()) }),
      gestures: true,
      onToggleHunt: () => this.toggleHunting(),
      onHuntFire: () => this.fireHuntingShot(),
      onHuntScope: () => this.toggleHuntScope(),
      onHuntSneak: () => this.toggleHuntSneak(),
      onHuntLure: () => this.useHuntLure(),
      onHuntDog: () => this.toggleHuntDog(),
      onHuntStand: () => this.toggleHuntStand(),
      onHuntWeaponSlot: (slot) => this.selectHuntWeaponSlot(slot),
      onCallSkateboard: () => this.startSkating(this.walk.x, this.walk.z, this.walk.yaw + Math.PI),
      onOffer: () => this.takeOffer(),
      ended: () => {
        this.setHunting(false);
        this.view.setWalking(false);
        this.camera.endWalk();
        document.querySelector("#toggle-walk")?.setAttribute("aria-pressed", "false");
        this.focus = null;
        this.hud.hideInspect();
        this.resize();
      },
    }, "city");
    this.graffiti = new Graffiti({
      city: () => this.city,
      scene: this.view.stage,
      tags: this.view.wallTags,
      meshes: () => this.view.solidMeshes(),
      lift: (x, z) => snowVisualLiftAt(this.city, x, z),
      night: () => this.view.isNight,
      say: (text) => this.walk.say(text),
      flash: (text) => this.flash(text),
      save: (tag) => {
        if (!this.applyLocal({ type: "tag", tag }, true).ok) return false;
        const saved = this.city.progress?.tags?.at(-1);
        if (saved) this.view.wallTags.keep(saved);
        return true;
      },
      drop: (id) => void (this.view.wallTags.forget(), this.applyLocal({ type: "tag", drop: id }, true)),
      me: () => this.hud.playerName(),
      tell: (cop) => { if (this.mode === "multi") this.socket?.emit("peer", { k: "c", ...(cop ?? { act: "off" }) }); },
      caught: (station) => {
        this.walk.exit();
        this.arrest(station);
      },
    });
    this.pierWheel = new PierWheelRide({
      canvas: () => this.canvas,
      gondolaPos: (wheel, idx) => this.view.piers.gondolaPosition(wheel, idx),
      pose: (x, y, z, yaw, pitch, fov) => {
        this.view.setWalking(true);
        this.camera.setWalkPose(x, y, z, yaw, pitch, fov);
      },
      onExit: (x, z, yaw) => {
        this.commitWalkStart(x, z, yaw);
      },
    });
    this.balloon = new BalloonRide({
      canvas: () => this.canvas,
      pose: (x, y, z, yaw, pitch, fovOverride) => {
        this.view.setWalking(true);
        this.camera.setWalkPose(x, y, z, yaw, pitch, fovOverride);
      },
      setHiddenBalloon: (index) => this.view.setHiddenBalloon(index),
      onLandWalk: (x, z, yaw) => {
        this.commitWalkStart(x, z, yaw);
      },
      onExitToOrbit: () => {
        this.view.setWalking(false);
        this.camera.endWalk();
        this.focus = null;
        this.hud.hideInspect();
        this.resize();
      },
      getAspect: () => (this.canvas.clientWidth || window.innerWidth) / Math.max(1, this.canvas.clientHeight || window.innerHeight),
    });
    this.view.attach(this.balloon.group);
    this.plane = new PlaneFlight({
      canvas: (realm) => (realm === "park" ? this.parkView.getCanvas() : this.canvas),
      pose: (realm, x, y, z, yaw, pitch, fovOverride, roll) => {
        if (realm === "park") {
          this.parkView.setPlanePose(x, y, z, yaw, pitch, fovOverride, roll);
        } else {
          this.view.setWalking(true);
          this.camera.setWalkPose(x, y, z, yaw, pitch, fovOverride, roll);
        }
      },
      onLandWalk: (realm, x, z, yaw) => {
        if (realm === "park") {
          this.parkView.setPlaneActive(false);
          this.parkView.endPlanePose();
          this.parkView.landWalkFromSky(x, z, yaw);
        } else {
          this.commitWalkStart(x, z, yaw);
        }
      },
      onExitToOrbit: (realm) => {
        if (realm === "park") {
          this.parkView.setPlaneActive(false);
          this.parkView.endPlanePose();
        } else {
          this.view.setWalking(false);
          this.camera.endWalk();
          this.focus = null;
          this.hud.hideInspect();
          this.resize();
        }
      },
      onFlyToPark: (kind, camMode, throttle, speed, roll, pitch) => {
        this.plane.group.parent?.remove(this.plane.group);
        this.view.setWalking(false);
        this.camera.endWalk();
        this.parkView.update(this.city);
        this.parkView.open();
        if (!this.parkView.isOpen) {
          this.view.attach(this.plane.group);
          this.plane.exit("orbit");
          return;
        }
        this.parkView.setPlaneActive(true);
        this.parkView.attachObject(this.plane.group);
        this.parkView.attachObject(this.plane.parkDitchGroup);
        this.plane.startInPark(kind, camMode, throttle, speed, roll, pitch);
      },
      onFlyToCity: (kind, camMode, throttle, speed, roll, pitch) => {
        this.parkView.setPlaneActive(false);
        this.plane.clearDitching("park");
        this.parkView.detachObject(this.plane.group);
        this.parkView.detachObject(this.plane.parkDitchGroup);
        this.parkView.close();
        this.view.attach(this.plane.group);
        this.plane.returnToCityFromPark(this.city, kind, camMode, throttle, speed, roll, pitch);
      },
      getAspect: (realm) => {
        const c = realm === "park" ? this.parkView.getCanvas() : this.canvas;
        return ((c?.clientWidth || window.innerWidth) / Math.max(1, c?.clientHeight || window.innerHeight));
      },
      flash: (text) => this.flash(text),
    });
    this.view.attach(this.plane.group);
    this.view.attach(this.plane.cityDitchGroup);
    this.view.attach(this.seaLayer.group);
    this.view.attach(this.signals.group);
    this.view.attach(this.raceLayer.group);
    this.placeSigns.groundAt = (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y);
    this.view.attach(this.placeSigns.group);
    this.homeSigns.groundAt = (x, z) => cityGroundY(this.city, x, z);
    this.view.attach(this.homeSigns.group);
    this.view.attach(this.view.fests.group);
    this.view.attach(this.callLayer.group);
    this.view.attach(this.crewLayer.group);
    this.crewLayer.skip = (call) => this.duty.callId === call.id;
    this.view.attach(this.view.storm.group);
    this.view.attach(this.fishingMode.group);
    this.fishingMode.setCallbacks({
      onState: (snap) => this.fishingUi.showHud(snap),
      onCatch: (caught) => {
        const prev = this.city.progress?.fishing?.records?.[caught.species.id];
        const newSpecies = !prev;
        const newRecord = !prev || caught.kg > prev.maxKg || caught.cm > prev.maxCm;
        this.applyLocal({ type: "fishing", op: "catch", species: caught.species.id, cm: caught.cm, kg: caught.kg, bait: caught.baitId });
        if (caught.coins > 0) wallet.earn("fish", caught.coins);
        this.fishingUi.setCatchFlags(newSpecies, newRecord);
      },
      onExit: () => {
        this.fishingUi.hideHud();
        this.fishingUi.closeModal();
      },
    });
    this.view.fests.groundAt = (x, z) => cityGroundY(this.city, x, z);
    this.view.fests.waterAt = (x, z) => {
      const at = worldToCell(this.city, x, z);
      return at !== null && isWater(this.city, cellIndex(this.city, at.x, at.y));
    };
    this.view.fests.bang = (distance) => { if (distance < 520 && !this.parkView.isOpen) playSfx("firework"); };
    this.view.storm.thunder = (delay, near) => { if (!this.parkView.isOpen) window.setTimeout(() => playSfx(near > 0.55 ? "thunder" : "thunderFar"), delay * 1000); };
    this.view.trains.groundAt = (x, z) => cityGroundY(this.city, x, z);
    this.view.trains.roofAt = (x, z) => this.solids.roofAt(x, z);
    this.races = this.makeRaces();
    sportGoals.onTrick = (names) => this.races.trick(names);
    this.seaPanel = new SeaPanel({
      dive: (id) => this.startDive(id),
      home: (id) => {
        if (this.seaOp({ op: "home", boat: id }).ok) playSfx("toggle");
      },
      sell: (id) => this.sellBoat(id),
      keep: (id, species) => this.keepFish(id, species),
      sonar: (id) => this.sonar(id),
      scrap: (id) => {
        if (this.seaOp({ op: "scrap", boat: id }).ok) {
          this.seaPanel.hide();
          this.flash(`Boot verschrottet: +${Math.round(BOAT_COST / 2).toLocaleString("de-DE")} €`);
        }
      },
      map: (id) => this.openSeaMap(id),
      close: () => this.seaPanel.hide(),
    });
    initQuestNudge(() => this.hud.playerName());
    this.coach = new Coach(document.querySelector<HTMLElement>("#quest")!, (step) => this.goalStep(step));
    document.querySelector("#roster-ping")?.addEventListener("click", () => this.sendPing());
    this.diveWalk = new WalkMode({
      eye: 0,
      speed: 4.2,
      canvas: () => this.canvas,
      blocked: (x, z) => this.diveBlocked(x, z),
      groundY: (x, z) => this.dive?.floorAt(x, z) ?? -5,
      pose: (x, y, z, yaw, pitch) => this.dive?.setPose(x, y, z, yaw, pitch),
      pick: (clientX, clientY) => {
        this.diveShoot(clientX, clientY);
        return false;
      },
      escape: () => false,
      ended: () => this.endDive(),
      swim: { floor: (x, z) => this.dive?.floorAt(x, z) ?? -5, ceiling: -0.45 },
      exitLabel: "Auftauchen",
    }, "dive");
    this.walkStart = new WalkStartBanner({
      defaultLabel: "Hier starten",
      onDefault: () => this.enterWalkDefault(),
      onCancel: () => this.cancelWalkStart(),
    });
    document.querySelector("#open-families")?.addEventListener("click", () => {
      this.familyDir.update(this.city);
      this.familyDir.toggle();
    });
    document.querySelector("#toggle-walk")?.addEventListener("click", () => {
      if (this.balloon.active) this.balloon.exit("orbit");
      if (this.plane.active) this.plane.exit("orbit");
    if (this.walk.active) this.walk.exit();
      else if (this.walkStart.open) this.cancelWalkStart();
      else this.beginWalkStart();
    });
    this.parkView = new ParkView({
      policeStatus: () => this.view.policeStatus(),
      onParkPoliceCalls: (count) => {
        this.view.setParkPoliceCalls(count);
        this.cityFb.update(this.city, this.view.policeStatus());
    this.familyDir.update(this.city);
      },
      command: (zoo) => this.applyLocal({ type: "zoo", zoo }),
      offerUndo: (label, zoo, spent) => this.offerUndo({ cells: [], layer: "bulldoze", label, spent, back: { type: "zoo", zoo } }),
      undo: () => this.performUndo(),
      sound: (cue) => playSfx(cue),
      opened: () => {
        this.clearWalkHold();
        this.wheel.hide();
        this.cancelWalkStart();
        this.life.toggle(false);
        this.cityFb.toggle(false);
        this.familyDir.toggle(false);
        this.orders.toggle(false);
        this.zooView.hide();
    this.wildlifeCard?.hide();
    this.view?.setSelectedWildAnimal(null);
    this.lastWildlifeAlertTick = this.city.progress?.wildlife?.lastAlert?.tick ?? -1;
        this.focus = null;
        this.hud.hideInspect();
        this.setRosterOpen(false);
        this.setChatOpen(false);
        this.setBriefOpen(false);
        if (isCompactHud()) {
          this.hud.setDemandOpen(false);
          this.hud.setMenuOpen(false);
        }
      },
      mode: (open) => {
        this.zooView.hide();
        this.zooView.park = open ? this.parkView.bridge : null;
        this.setTool("inspect");
        this.hud.hideInspect();
        if (!open) {
          if (this.plane.active && this.plane.currentRealm === "park") {
            this.plane.exit("silent");
            this.plane.group.parent?.remove(this.plane.group);
            this.view.attach(this.plane.group);
          }
          this.plane.clearDitching("park");
          this.plane.parkDitchGroup.parent?.remove(this.plane.parkDitchGroup);
          this.resize();
        }
      },
      habitat: (cell) => this.zooView.showHabitat(this.city, cell),
      animal: (id) => this.zooView.showAnimal(this.city, id),
      ownAvatar: () => this.ownAvatar(),
      zoo: () => this.zooView.showZoo(this.city),
      closeHabitat: () => this.zooView.hide(),
      build: () => this.zooView.buildMode,
      buildAt: (x, y) => this.zooView.buildAt(x, y),
      endBuild: () => this.zooView.setBuilding(false),
      frame: () => this.zooView.frame(),
      flash: (text) => this.flash(text),
      togglePan: () => this.setPanMode(!this.panMode),
      toggleOrbit: () => this.setOrbitMode(!this.orbitMode),
      isMulti: () => this.mode === "multi" && Boolean(this.socket?.connected),
      localPlayer: () => ({ id: this.playerId, name: this.myName() }),
      brawlJoin: (payload) => this.socket?.emit("brawlJoin", payload),
      brawlAction: (action) => this.socket?.emit("brawlAction", { action }),
      brawlLeave: () => this.socket?.emit("brawlLeave"),
    });
    bindAudioControls();
    listenToMenus(document);
    this.shop = new Shop({
      avatar: () => this.ownAvatar() ?? defaultAvatarForSeed(this.myName()),
      wear: (accessory) => {
        this.updateCurrentProfileAvatar({ ...(this.ownAvatar() ?? defaultAvatarForSeed(this.myName())), accessory });
      },
      city: () => (this.playing && this.activeCityId && this.mode === "multi" && this.playKind !== "level" ? { code: this.activeCityId, name: readyTown(this.activeCityId)?.name || loadCitySlot(this.activeCityId, localStorage)?.name || this.activeCityId } : null),
      say: (text) => this.flash(text),
    });
    mountCoinNote(() => this.shop.open());
    loadSticks();
    for (const [from, to] of [["#menu-lobby", "#open-lobby"], ["#mark-pop", "#open-families"]] as const) document.querySelector(from)?.addEventListener("click", () => document.querySelector<HTMLButtonElement>(to)?.click());
    document.querySelector("#open-pass")?.addEventListener("click", () => this.passCard.show());
    document.querySelector("#pass-chip")?.addEventListener("click", () => this.passCard.show());
    let sticks: StickSheet | null = null;
    document.querySelector("#open-sticks")?.addEventListener("click", () => (sticks ??= new StickSheet()).show());
    coopLog.add = (name, text, open) => this.bell.add({ key: `${name}|${text}`, icon: "friend", title: name, text, open });
    sportGoals.onRide = (values) => {
      this.rodeContest(values);
      void this.races.rode(values);
    };
    sportGoals.onShop = () => this.shop.open("board");
    sportGoals.onPaint = () => { if (this.albumCity()) this.atelier.show("board"); else this.flash("Malen geht nur in einer eigenen Stadt."); };
    document.querySelector("#lobby-shop")?.addEventListener("click", () => this.shop.open());
    mountEyeSetting();
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.canvasSize = new CanvasSize(this.canvas);
    this.hud.setContinueVisible(this.currentProfileCities().length > 0);
    this.hud.setLevelUnlock(loadUnlockedLevel(this.profileId));
    this.setBriefOpen(false);
    this.hud.setRosterOpen(false);
    this.hud.setChatOpen(false);
    this.hud.setChatUnread(0);
    this.hud.setChatEnabled(false, "Chat gibt es im Koop.");
    this.hud.setPanMode(false);
    this.hud.setOrbitMode(false);
    this.hud.setPeerCursors([]);
    this.hud.setOverlays(this.overlays);
    this.hud.setQuality(loadGfxPreset());
    this.paintVignette();
    this.hud.setRoomName(suggestCityName(this.knownCodes()));
    this.bootProfiles();
    // Everything on this device becomes visible for everybody, not only the profile that is picked
    window.setTimeout(() => void this.shareAll(), 4000);
    if (loadDemoBuddyPref()) this.setDemoBuddy(true);
    this.setTool("inspect");
    this.canvas.tabIndex = 0;
    this.canvas.focus({ preventScroll: true });
    onCompactHudChange((compact) => {
      if (compact) {
        this.setBriefOpen(false);
        this.setRosterOpen(false);
        this.setChatOpen(false);
      } else if (this.playKind === "level") {
        this.setBriefOpen(true);
      }
      this.refreshHint();
    });
    this.rememberWorker(false);
    void this.refreshLobby();
    // Only while someone looks at the list: a forgotten tab must not use up the free hosting
    const pollLobby = (): void => {
      if (this.lobbyBusy || document.hidden) return;
      if (!this.playing || !document.getElementById("lobby")?.hidden) void this.refreshLobby();
    };
    window.setInterval(pollLobby, isDevServer ? 4000 : 12_000);
    window.setInterval(() => { if (!document.hidden) this.tellPlaying(120_000); }, 10_000);
    document.addEventListener("visibilitychange", pollLobby);
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.tellPlaying(20_000); });
    watchForUpdate();
    // Leaving the tab: hand over the last minute too. Coming back: look what other devices did.
    document.addEventListener("visibilitychange", () => {
      if (!this.profileId || this.playKind === "level") return;
      if (!document.hidden) {
        void checkForUpdate();
        if (!this.playing) void this.cloud.sync(this.profileId);
      } else if (this.playing && this.activeCityId && this.persistActiveCity()) {
        this.cloud.citySaved(this.profileId, this.activeCityId, true);
      }
    });
    // Reloading the page must keep storm damage and the repairs already paid for.
    window.addEventListener("pagehide", () => this.saveStormDamageOnExit());
    const hideInspect = this.hud.hideInspect.bind(this.hud);
    this.hud.hideInspect = () => {
      hideInspect();
      this.view.setSnowCannonRadius(null, null);
    };
    this.publish();
    this.bootLookPreview();
    requestAnimationFrame((time) => this.frame(time));
    if (new URLSearchParams(location.search).has("e2e")) {
      this.attachE2e();
      this.attachSeaE2e();
    }
  }

  /** Browser-test helper: project buildable cells so Playwright can click the real canvas. */
  private attachE2e(): void {
    const self = this;
    (window as unknown as { __g: unknown }).__g = self;
    (window as unknown as { __citylineE2E: unknown }).__citylineE2E = {
      stormState() {
        return self.storm.snapshot();
      },
      stormRepairState() {
        return {
          city: self.activeCityId,
          ready: self.cityReady,
          mode: self.mode,
          funds: self.city.funds,
          tick: self.city.tick,
          damage: self.stormDamage.serialize(),
          saved: (self.city.progress?.stormDamage ?? []).map((d) => ({ ...d })),
          workers: self.stormWorkers.map((w) => ({ ...w })),
        };
      },
      triggerStorm(phase: "warning" | "active" | "aftermath" = "active", prepared = false) {
        if (phase === "warning") self.storm.beginWarning("storm", 12);
        else if (phase === "active") {
          self.storm.startActive("storm", prepared, 60);
          // Fast-forward slightly into peak so rain, hail, flood, wind are all visible immediately
          for (let i = 0; i < 65; i += 1) self.storm.step(0.25, self.city, self.stormDamage);
        } else {
          self.storm.startActive("storm", prepared, 5);
          for (let i = 0; i < 25; i += 1) self.storm.step(0.25, self.city, self.stormDamage);
        }
        const snap = self.storm.snapshot();
        self.view.setStorm(snap);
        return snap;
      },
      fishCatch() {
        return self.fishingMode.debugCatch();
      },
      stopStorm() {
        self.storm.stop();
        self.stormDamage.reset();
        self.stormWorkers.length = 0;
        self.view.setStorm(self.storm.snapshot(), [], []);
      },
      triggerTornado(prepared = false) {
        self.storm.startActive("tornado", prepared, 60);
        for (let i = 0; i < 20; i += 1) self.storm.step(0.25, self.city, self.stormDamage);
        // Position funnel right next to an active city road so nearby cars visibly lift into the vortex
        if (self.storm.tornado) {
          for (let i = 0; i < self.city.roads.length; i += 1) {
            if (self.city.roads[i]) {
              const rc = cellCoords(self.city, i);
              const rw = cellToWorld(self.city, rc.x, rc.y);
              self.storm.tornado.x = rw.x + 2;
              self.storm.tornado.z = rw.z + 2;
              break;
            }
          }
        }
        const snap = self.storm.snapshot();
        self.view.setStorm(snap, self.stormDamage.list(), self.stormWorkers);
        return snap;
      },
      triggerRepairScene() {
        self.storm.stop();
        self.stormDamage.reset();
        self.stormWorkers.length = 0;
        const targets: number[] = [];
        for (let i = 0; i < self.city.width * self.city.height && targets.length < 4; i += 1) {
          if (self.city.zones[i] !== Zone.None && self.city.levels[i] > 0) targets.push(i);
        }
        for (const c of targets) self.stormDamage.damage(self.city, c, "tornado", 3);
        for (let i = 0; i < 20; i += 1) {
          stepStormRepairs(0.15, self.city, self.stormDamage, self.stormWorkers, () => true);
        }
        self.view.setStorm(self.storm.snapshot(), self.stormDamage.list(), self.stormWorkers);
        if (targets.length > 0) {
          const coords = cellCoords(self.city, targets[0]!);
          return coords;
        }
        return null;
      },
      placeDikeNearCoast() {
        // Place a line of 3 Dikes + 1 LightningRod on free coastal land to test flood hold-back visually
        const placed: { x: number; y: number }[] = [];
        for (let y = 4; y < self.city.height - 4 && placed.length < 3; y += 1) {
          for (let x = 4; x < self.city.width - 4 && placed.length < 3; x += 1) {
            const idx = cellIndex(self.city, x, y);
            if (isWater(self.city, idx) || self.city.zones[idx] !== Zone.None || self.city.services[idx] !== ServiceKind.None || self.city.roads[idx] !== 0) continue;
            // Check adjacent to water
            let nearWater = false;
            for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]] as const) {
              if (isWater(self.city, cellIndex(self.city, x + dx, y + dy))) nearWater = true;
            }
            if (!nearWater) continue;
            self.applyLocal({ type: "service", index: idx, kind: ServiceKind.Dike });
            placed.push({ x, y });
          }
        }
        return placed;
      },
      snapshot() {
        let roads = 0;
        let homes = 0;
        for (let i = 0; i < self.city.roads.length; i += 1) if (self.city.roads[i]) roads += 1;
        for (let i = 0; i < self.city.levels.length; i += 1) {
          if (self.city.levels[i] > 0 && self.city.zones[i] === Zone.Residential) homes += 1;
        }
        return {
          mode: self.mode,
          room: self.room,
          funds: self.city.funds,
          roads,
          homes,
          playing: self.playing,
          tick: self.city.tick,
          harbors: [...self.city.services].filter((kind) => kind === ServiceKind.Harbor).length,
          airports: [...self.city.services].filter((kind) => kind === ServiceKind.Airport).length,
          boats: (self.view as unknown as { boats?: unknown[] }).boats?.length ?? 0,
        };
      },
      apply(command: Command) {
        self.applyLocal(command);
        return { funds: self.city.funds, revision: self.city.revision };
      },
      tierparkCells() {
        const out: number[] = [];
        for (let i = 0; i < self.city.services.length; i += 1) if (self.city.services[i] === ServiceKind.Tierpark) out.push(i);
        return { out, relaxed: !!self.city.relaxed, progress: self.city.progress ? { rank: self.city.progress.rank, off: self.city.progress.off } : null, w: self.city.width, stats: buildMeta(self.city).stats };
      },
      zoo() {
        return JSON.parse(JSON.stringify(self.city.progress?.zoo ?? null));
      },
      tourism() {
        return JSON.parse(JSON.stringify({
          state: self.city.progress?.tourism ?? null,
          reserve: reserveByRole(self.city),
          centers: tourismCenters(self.city),
          tick: self.city.tick,
        }));
      },
      zooUi() {
        return self.zooView.e2e();
      },
      waveDebug(action: string, arg?: unknown) {
        const sw = self.view.surfWaves;
        if (action === "spots") {
          return sw.sims.map((sim, i) => ({
            i,
            reef: sim.spot.style.name,
            monster: sim.monster,
            calm: sim.calm,
            originX: sim.spot.originX,
            originZ: sim.spot.originZ,
            shoreDirX: sim.spot.shoreDirX,
            shoreDirZ: sim.spot.shoreDirZ,
            alongDirX: sim.spot.alongDirX,
            alongDirZ: sim.spot.alongDirZ,
            peelDir: sim.spot.peelDir,
            metres: sim.metres,
          }));
        }
        if (action === "config") {
          sw.debug.setConfig((arg ?? {}) as Partial<WaveDebugConfig>);
          paintWaveDebugUi();
          paintDevMenu();
          return { ...sw.debug.config };
        }
        if (action === "toggleAll") {
          sw.debug.toggleAll(Boolean(arg));
          paintWaveDebugUi();
          paintDevMenu();
          return { ...sw.debug.config };
        }
        if (action === "addBuoy" && arg && typeof arg === "object") {
          const { x, z } = arg as { x: number; z: number };
          const n = sw.debug.addCustomBuoy(x, z);
          paintWaveDebugUi();
          paintDevMenu();
          return n;
        }
        if (action === "clearBuoys") {
          sw.debug.clearCustomBuoys();
          paintWaveDebugUi();
          paintDevMenu();
          return 0;
        }
        if (action === "readout") return sw.debug.readout(self.waveInView());
        if (action === "lookSpot") {
          const idx = typeof arg === "number" ? arg : sw.sims.findIndex((s) => s.monster) >= 0 ? sw.sims.findIndex((s) => s.monster) : 0;
          const sim = sw.sims[idx] ?? sw.sim;
          if (!sim) return null;
          const sp = sim.spot;
          // Aim camera from slightly offshore/side looking along the breaking face
          const az = Math.atan2(-sp.shoreDirX * 0.7 - sp.alongDirX * sp.peelDir * 0.7, -sp.shoreDirZ * 0.7 - sp.alongDirZ * sp.peelDir * 0.7);
          self.camera.target.set(sp.originX, 2, sp.originZ);
          self.camera.distance = 62;
          self.camera.polar = 1.18;
          self.camera.azimuth = az;
          return { reef: sp.style.name, monster: sim.monster, originX: sp.originX, originZ: sp.originZ };
        }
        if (action === "step") {
          const steps = typeof arg === "number" ? arg : 20;
          for (const sim of sw.sims) {
            if (!sim.calm) for (let k = 0; k < steps; k += 1) sim.step(0.05);
          }
          return true;
        }
        return null;
      },
      parkUi() {
        return self.parkView.e2e();
      },
      /** Graphics style (Standard / Kontur / Cel / Pixel sanft / Pixel-Art / Comic). */
      style() {
        return currentStyle();
      },
      setStyle(style: GfxStyle) {
        setGfxStyle(style);
        const select = document.querySelector<HTMLSelectElement>("#gfx-style");
        if (select) select.value = style;
        return currentStyle();
      },
      openHabitat(cell: number) {
        self.showCell(cellCoords(self.city, cell));
      },
      /** Time compression for tests (solo only): run the zoo n ticks ahead. */
      advanceZoo(ticks: number) {
        if (self.mode !== "single") return false;
        for (let k = 0; k < ticks; k += 1) {
          self.city.tick += 1;
          stepZoo(self.city);
        }
        self.rememberWorker(true);
        self.publish();
        return true;
      },
      /** Free flat land block (w×h) near the camera target, for building a test zoo. */
      /** Cell under the camera target (screenshot scripts). */
      focusCell(): { x: number; y: number } {
        return worldToCell(self.city, self.camera.target.x, self.camera.target.z) ?? { x: self.city.width >> 1, y: self.city.height >> 1 };
      },
      focusWorld(x: number, z: number, dist = 30) {
        self.camera.focusNear(x, z, dist, 0);
      },
      screenOfWorld(x: number, z: number, y = 0.2): { x: number; y: number } {
        self.cursorNdc.set(x, y, z).project(self.camera.camera);
        const rect = (document.querySelector("canvas") as HTMLCanvasElement).getBoundingClientRect();
        return { x: rect.left + ((self.cursorNdc.x + 1) / 2) * rect.width, y: rect.top + ((1 - self.cursorNdc.y) / 2) * rect.height };
      },
      /** Road side of the 3×3 Erlebnispark whose centre cell is given (screenshot scripts). */
      tierparkSide(x: number, y: number): { dx: number; dy: number } | null {
        return tierparkRoadSide(self.city, cellIndex(self.city, x, y));
      },
      findArea(w: number, h: number): { x: number; y: number } | null {
        const center = worldToCell(self.city, self.camera.target.x, self.camera.target.z) ?? { x: self.city.width >> 1, y: self.city.height >> 1 };
        for (let r = 0; r < 40; r += 1) {
          for (let dy = -r; dy <= r; dy += 1) {
            for (let dx = -r; dx <= r; dx += 1) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              const x0 = center.x + dx;
              const y0 = center.y + dy;
              if (x0 < 2 || y0 < 2 || x0 + w >= self.city.width - 2 || y0 + h >= self.city.height - 2) continue;
              let free = true;
              const ground = cellHeight(self.city, x0, y0);
              for (let y = y0; y < y0 + h && free; y += 1) {
                for (let x = x0; x < x0 + w && free; x += 1) {
                  const index = cellIndex(self.city, x, y);
                  if (placeBlockReason(self.city, index, "road") || self.cellHasStructure(index) || Math.abs(cellHeight(self.city, x, y) - ground) > 0.01) free = false;
                }
              }
              if (free) return { x: x0, y: y0 };
            }
          }
        }
        return null;
      },
      setTool(tool: ToolId) {
        self.setTool(tool);
      },
      terraformAt(wx: number, wz: number, mode: TerrainBrushMode, radius = 2.2, material?: TerrainMaterialId) {
        return self.applyTerraformAt(wx, wz, mode, radius, 1.4, material);
      },
      terrainHeight(wx: number, wz: number) {
        return sampleLiveTerrainHeight(self.city, wx, wz);
      },
      terrainDeltaCount() {
        return Object.keys(self.city.terrainDeltas?.h ?? {}).length;
      },
      callExcavator() {
        self.startCityExcavator();
      },
      excavatorState() {
        return self.excavatorRide.state;
      },
      excavatorDig() {
        self.excavatorRide.triggerDig();
      },
      excavatorDump() {
        self.excavatorRide.triggerDump();
      },
      excavatorCam(mode?: "3p" | "1p") {
        self.excavatorRide.toggleCamera(mode);
      },
      excavatorZoom(delta: number) {
        self.excavatorRide.adjustZoom(delta);
      },
      excavatorOrbit(dYaw: number, dPitch: number) {
        self.excavatorRide.orbitBy(dYaw, dPitch);
      },
      startWakeboarding(harborCell?: number, role: WakeRole = "rider") {
        let cell = harborCell ?? -1;
        if (cell < 0) {
          for (let i = 0; i < self.city.services.length; i += 1) {
            if (self.city.services[i] === ServiceKind.Harbor) {
              cell = i;
              break;
            }
          }
        }
        self.startWakeboarding(cell, role);
      },
      wakeboardState() {
        return self.wakeboardRide.state;
      },
      wakeboardSteer(value: number | null) {
        self.wakeboardRide.setScriptSteer(value);
      },
      wakeboardSwap() {
        self.wakeboardRide.requestSwap();
      },
      wakeboardSpin(held: boolean) {
        self.wakeboardRide.setSpinHeld(held);
      },
      wakeboardJump() {
        return self.wakeboardRide.triggerJump();
      },
      wakeboardTrick(kind: WakeboardTrickKind) {
        return self.wakeboardRide.triggerTrick(kind);
      },
      wakeboardCam(mode?: "3p" | "1p") {
        self.wakeboardRide.toggleCamera(mode);
      },
      wakeboardExit() {
        self.wakeboardRide.stop(true);
      },
      startSnowboarding(anchorCell?: number, rideLift = false) {
        let cell = anchorCell ?? -1;
        if (cell < 0) {
          for (let i = 0; i < self.city.services.length; i += 1) {
            if (isSkiEntryService(self.city.services[i] ?? 0)) {
              cell = i;
              break;
            }
          }
        }
        if (cell >= 0) self.startSnowboarding(cell, rideLift);
      },
      skate(cell?: number, at?: { x: number; z: number; yaw: number }) {
        if (at) self.startSkating(at.x, at.z, at.yaw);
        else self.skateAt(cell ?? self.city.services.indexOf(ServiceKind.Skatepark));
      },
      skateBuild(cell?: number) {
        self.buildSkatepark(cell ?? self.city.services.indexOf(ServiceKind.Skatepark));
      },
      skateRide: () => self.skateRide,
      startWater: (kind: WaterKind, near?: { x: number; z: number }, facing?: number) => self.startWaterRide(kind, near, facing),
      editCustomRail: (existing?: CustomRail | null, anchor?: { x: number; z: number }) => self.editCustomRail(existing ?? null, anchor),
      waterRide: () => self.waterRide,
      startSurf: (x?: number, z?: number) => self.startSurfing(-1, x !== undefined && z !== undefined ? { x, z } : undefined),
      surfRide: () => self.surfRide,
      togglePierBoard: () => self.togglePierBoard(),
      triggerPierCaveman: () => self.triggerPierCaveman(),
      skateTrick: (id: SkateTrickId | null) => self.skateRide.trick(id),
      snowboardState() {
        return self.snowboardRide.state;
      },
      liftDebug(cell: number) {
        return { restaurant: summitRestaurantOf(self.city, cell) ?? null, ride: self.snowboardRide.debugGeometry() };
      },
      snowboardInput(steer: number | null, throttle: number | null = null) {
        self.snowboardRide.setScriptInput(steer, throttle);
      },
      snowboardJump() {
        return self.snowboardRide.triggerJump();
      },
      snowboardTrick(kind: SnowboardTrickKind) {
        return self.snowboardRide.triggerTrick(kind);
      },
      snowboardCam(mode?: "3p" | "1p") {
        self.snowboardRide.toggleCamera(mode);
      },
      snowboardReset() {
        self.snowboardRide.resetToSummit();
      },
      snowboardExit() {
        self.snowboardRide.stop(true);
      },
      precipStats() {
        return self.view.precipitationStats();
      },
      skiResortStats() {
        return {
          snowDepth: citySnowDepth(self.city),
          activePlumes: self.view.skiResort.activePlumeCount(),
          remoteRiders: self.view.peerFigures.size,
        };
      },
      injectRemoteSnowboarder(pose: SnowboardPosePayload) {
        self.view.setPeerFigure(pose, null);
      },
      cellScreen(x: number, y: number): { x: number; y: number } | null {
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        const width = self.canvas.clientWidth || window.innerWidth;
        const height = self.canvas.clientHeight || window.innerHeight;
        const rect = self.canvas.getBoundingClientRect();
        const world = cellToWorld(self.city, x, y);
        self.cursorNdc.set(world.x, 0.2, world.z).project(self.camera.camera);
        if (self.cursorNdc.z < -1 || self.cursorNdc.z > 1) return null;
        return {
          x: rect.left + (self.cursorNdc.x * 0.5 + 0.5) * width,
          y: rect.top + (-self.cursorNdc.y * 0.5 + 0.5) * height,
        };
      },
      placeReason(x: number, y: number, tool?: ToolId): string | null {
        const index = cellIndex(self.city, x, y);
        const used = tool ?? self.tool;
        const kind = SERVICES[used];
        if (kind) return placeBlockReason(self.city, index, "service", { kind });
        if (BUILDINGS[used as keyof typeof BUILDINGS]) return placeBlockReason(self.city, index, "build");
        if (used === "flatten") return placeBlockReason(self.city, index, "sculpt", { mode: "flat" });
        if (used === "raise") return placeBlockReason(self.city, index, "sculpt", { mode: "raise" });
        return placeBlockReason(self.city, index, used as "line");
      },
      coop() {
        let ghostCells = 0;
        for (const ghost of self.peerGhosts.values()) ghostCells += ghost.cells.length;
        return { ghostCells, followId: self.followId, cam: { x: self.camera.target.x, z: self.camera.target.z }, playerId: self.playerId };
      },
      cityWidth(): number {
        return self.city.width;
      },
      cellInfo(index: number) {
        return { service: self.city.services[index], zone: self.city.zones[index], level: self.city.levels[index] };
      },
      canHarbor(x: number, y: number): boolean {
        return canPlaceHarbor(self.city, cellIndex(self.city, x, y));
      },
      /** Cell of the city notice board (-1 = none). */
      noticeCell(): number {
        return self.view.noticeBoardCell();
      },
      lookAt(x: number, y: number, distance = 48, polar?: number, lift?: number, azimuth?: number) {
        const world = cellToWorld(self.city, x, y);
        self.camera.target.set(world.x, 0, world.z);
        self.camera.distance = distance;
        if (polar !== undefined) self.camera.polar = polar;
        if (lift !== undefined) self.camera.lookLift = lift;
        if (azimuth !== undefined) self.camera.azimuth = azimuth;
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
      },
      lookSea(kind: "harbor" | "boats" | "overview" | "beach" | "airport") {
        const e2e = (window as unknown as { __citylineE2E: { findHarbor: () => { x: number; y: number } | null; findBeach: () => { x: number; y: number } | null; findAirport: () => { x: number; y: number } | null; findCoast: () => { x: number; y: number } | null; lookAt: (x: number, y: number, distance?: number, polar?: number, lift?: number, azimuth?: number) => void } }).__citylineE2E;
        const harbor = e2e.findHarbor();
        const beach = e2e.findBeach();
        const airport = e2e.findAirport();
        const coast = harbor ?? beach ?? e2e.findCoast();
        if (!coast) return;
        const dir = waterDir(self.city, coast.x, coast.y);
        const inland = Math.atan2(-dir.dx, -dir.dy);
        if (kind === "boats") e2e.lookAt(coast.x + dir.dx * 2, coast.y + dir.dy * 2, 42, 0.92, 1.4, inland + 0.18);
        else if (kind === "harbor") e2e.lookAt(coast.x + dir.dx * 1.2, coast.y + dir.dy * 1.2, 32, 0.94, 1.1, inland + 0.62);
        else if (kind === "beach") {
          const target = beach ?? coast;
          e2e.lookAt(target.x + dir.dx * 1.4, target.y + dir.dy * 1.4, 22, 1.05, 0.9, inland + 0.18);
        } else if (kind === "airport") {
          const target = airport ?? coast;
          e2e.lookAt(target.x + 1, target.y, 36, 0.85, 1.7, 0.18);
        } else e2e.lookAt(coast.x - dir.dx * 7, coast.y - dir.dy * 8, 118, 0.96, 12, inland + 0.06);
      },
      setHour(hour: number) {
        setDevPreview({ hour: null });
        self.city.tick = Math.round(((hour % 24) / 24) * 600);
        self.rememberWorker(false);
        self.publish();
      },
      /** Solo tests/shots: jump to an exact tick (weather + clock), then step the park once. */
      setTick(tick: number) {
        if (self.mode !== "single") return false;
        setDevPreview({ hour: null });
        let at = Math.max(0, tick | 0);
        if (at % 4 !== 0) at += 4 - (at % 4);
        self.city.tick = at;
        stepZoo(self.city);
        self.rememberWorker(false);
        self.publish();
        return { ok: true, tick: self.city.tick };
      },
      setChrome(on: boolean) {
        self.view.setDecorations(on);
        if (on) delete document.body.dataset.look;
        else document.body.dataset.look = "shot";
        self.setQuality("high");
        self.publish();
      },
      findCoast(): { x: number; y: number; screen: { x: number; y: number } } | null {
        for (let y = 3; y < self.city.height - 3; y += 1) {
          for (let x = 3; x < self.city.width - 3; x += 1) {
            const index = cellIndex(self.city, x, y);
            if (!canPlaceHarbor(self.city, index)) continue;
            return { x, y, screen: { x: 0, y: 0 } };
          }
        }
        for (let y = 3; y < self.city.height - 3; y += 1) {
          for (let x = 3; x < self.city.width - 3; x += 1) {
            const index = cellIndex(self.city, x, y);
            if (self.city.terrain[index] === 1) continue;
            if (self.city.services[index] !== ServiceKind.None || self.city.levels[index] > 0) continue;
            if (!isBeach(self.city, index) && !adjacentToOcean(self.city, index)) continue;
            return { x, y, screen: { x: 0, y: 0 } };
          }
        }
        return null;
      },
      findInland(): { x: number; y: number } | null {
        for (let y = 16; y < self.city.height - 16; y += 1) {
          for (let x = 16; x < self.city.width - 16; x += 1) {
            const index = cellIndex(self.city, x, y);
            if (self.city.terrain[index] === 1) continue;
            if (adjacentToOcean(self.city, index) || isBeach(self.city, index)) continue;
            if (self.city.services[index] !== ServiceKind.None) continue;
            return { x, y };
          }
        }
        return null;
      },
      findHarbor(): { x: number; y: number } | null {
        for (let i = 0; i < self.city.services.length; i += 1) {
          if (self.city.services[i] === ServiceKind.Harbor) return cellCoords(self.city, i);
        }
        return null;
      },
      findAirport(): { x: number; y: number } | null {
        for (let i = 0; i < self.city.services.length; i += 1) {
          if (self.city.services[i] === ServiceKind.Airport) return cellCoords(self.city, i);
        }
        return null;
      },
      inspectCell(x: number, y: number) {
        self.showCell({ x, y });
      },
      findBeach(): { x: number; y: number } | null {
        const crowd = beachVisitors(self.city, 36);
        if (crowd.length > 0) {
          const counts = new Map<number, number>();
          let bestCell = crowd[0].cell;
          let bestCount = 0;
          for (const visitor of crowd) {
            const next = (counts.get(visitor.cell) ?? 0) + 1;
            counts.set(visitor.cell, next);
            if (next > bestCount) {
              bestCount = next;
              bestCell = visitor.cell;
            }
          }
          const { x, y } = cellCoords(self.city, bestCell);
          return { x, y };
        }
        let best: { x: number; y: number } | null = null;
        let score = -1;
        for (let y = 2; y < self.city.height - 2; y += 1) {
          for (let x = 2; x < self.city.width - 2; x += 1) {
            const index = cellIndex(self.city, x, y);
            if (!isBeach(self.city, index)) continue;
            if (self.city.services[index] !== ServiceKind.None) continue;
            let homes = 0;
            for (let dy = -5; dy <= 5; dy += 1) {
              for (let dx = -5; dx <= 5; dx += 1) {
                const nx = x + dx;
                const ny = y + dy;
                if (!inBounds(self.city, nx, ny)) continue;
                const home = cellIndex(self.city, nx, ny);
                if (self.city.zones[home] === Zone.Residential && self.city.levels[home] > 0) homes += 1;
              }
            }
            if (homes > score) {
              score = homes;
              best = { x, y };
            }
          }
        }
        return best;
      },
      roadRun(): { cells: { x: number; y: number }[]; screens: { x: number; y: number }[] } | null {
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        const width = self.canvas.clientWidth || window.innerWidth;
        const height = self.canvas.clientHeight || window.innerHeight;
        const rect = self.canvas.getBoundingClientRect();
        const project = (cx: number, cy: number) => {
          const world = cellToWorld(self.city, cx, cy);
          self.cursorNdc.set(world.x, 0.2, world.z).project(self.camera.camera);
          if (self.cursorNdc.z < -1 || self.cursorNdc.z > 1) return null;
          const x = (self.cursorNdc.x * 0.5 + 0.5) * width;
          const y = (-self.cursorNdc.y * 0.5 + 0.5) * height;
          if (x < 8 || y < 8 || x > width - 8 || y > height - 8) return null;
          return { x: rect.left + x, y: rect.top + y };
        };
        for (let y = 8; y < self.city.height - 8; y += 1) {
          let run: { x: number; y: number }[] = [];
          for (let x = 8; x < self.city.width - 8; x += 1) {
            const index = cellIndex(self.city, x, y);
            if (canPlace(self.city, index, "road")) run.push({ x, y });
            else run = [];
            if (run.length >= 6) {
              const screens = run.map((cell) => project(cell.x, cell.y));
              if (screens.every(Boolean)) return { cells: run, screens: screens as { x: number; y: number }[] };
              run = run.slice(-3);
            }
          }
        }
        return null;
      },
      cottageSpot(): { x: number; y: number; screen: { x: number; y: number } } | null {
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        const width = self.canvas.clientWidth || window.innerWidth;
        const height = self.canvas.clientHeight || window.innerHeight;
        const rect = self.canvas.getBoundingClientRect();
        for (let i = 0; i < self.city.roads.length; i += 1) {
          if (!self.city.roads[i]) continue;
          const { x, y } = cellCoords(self.city, i);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (!inBounds(self.city, nx, ny)) continue;
            if (!canPlace(self.city, cellIndex(self.city, nx, ny), "build")) continue;
            const world = cellToWorld(self.city, nx, ny);
            self.cursorNdc.set(world.x, 0.2, world.z).project(self.camera.camera);
            if (self.cursorNdc.z < -1 || self.cursorNdc.z > 1) continue;
            const sx = (self.cursorNdc.x * 0.5 + 0.5) * width;
            const sy = (-self.cursorNdc.y * 0.5 + 0.5) * height;
            if (sx < 8 || sy < 8 || sx > width - 8 || sy > height - 8) continue;
            return { x: nx, y: ny, screen: { x: rect.left + sx, y: rect.top + sy } };
          }
        }
        return null;
      },
      stats() {
        return buildMeta(self.city).stats;
      },
      /** 0.138 (Test): where a parked car is on screen (to tap it). */
      parkedCarScreen() {
        return self.view.parkedCarScreen(self.camera.camera, window.innerWidth, window.innerHeight);
      },
      roadCarScreens() {
        self.camera.camera.updateMatrixWorld(true);
        const rect = self.canvas.getBoundingClientRect();
        return self.view.roadCarScreens(self.camera.camera, rect.width, rect.height).map((c) => ({ ...c, x: c.x + rect.left, y: c.y + rect.top }));
      },
      lookWorld(x: number, z: number, d: number) {
        self.camera.target.set(x, 0, z);
        self.camera.setDistance(d);
        self.camera.update(0);
      },
      cameraDistance() {
        return self.camera.distance;
      },
      setCameraDistance(d: number) {
        self.camera.setDistance(d);
        self.camera.update(0);
      },
      inspectKind() {
        const el = document.querySelector<HTMLElement>("#inspector");
        return { hidden: !el || el.hidden, kicker: el?.querySelector(".kicker, .eyebrow")?.textContent ?? "", text: el?.innerText?.slice(0, 160) ?? "", tool: self.tool };
      },
      /** 0.146 (Test): where a moving logistics truck is on screen (to tap it). */
      firstTruckScreen() {
        return self.view.firstTruckScreen(self.camera.camera, window.innerWidth, window.innerHeight);
      },
      /** 0.146 (Test): frame the first active logistics truck. */
      lookAtTruck(distance = 32, polar = 0.85) {
        const trucks = logisticsOf(self.city).trucks;
        if (trucks.length === 0) return false;
        const pos = self.view.truckWorldPos(trucks[0].id);
        if (!pos) return false;
        self.camera.target.set(pos.x, 0, pos.z);
        self.camera.distance = distance;
        self.camera.polar = polar;
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        return true;
      },
      /** 0.147 (Test): top up solo resources for deterministic studio showcase playtests. */
      grantTestResources() {
        self.city.funds = 250_000;
        self.city.wood = 250;
        self.city.steel = 250;
        self.city.food = 80;
        self.rememberWorker(true);
        self.publish();
      },
      /** 0.147 (Test): frame a live walking resident close up. */
      lookAtResident(distance = 14, polar = 1.05) {
        const pos = self.view.firstPedestrianWorld();
        if (!pos) return false;
        self.camera.target.set(pos.x, 0, pos.z);
        self.camera.distance = distance;
        self.camera.polar = polar;
        self.camera.lookLift = 1.0;
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        return true;
      },
      /** 0.147 (Test): apply a simulation command and publish immediately. */
      runCmd(cmd: Command) {
        const res = applyCommand(self.city, cmd);
        if (res.applied.length > 0) refreshUtilities(self.city);
        self.rememberWorker(true);
        self.publish();
        return res;
      },
      /** 0.147 (Test): step simulation n ticks ahead and publish (including delivery popups). */
      stepTicks(n = 1) {
        for (let k = 0; k < n; k += 1) stepSimulation(self.city);
        self.noticeArrivals();
        self.rememberWorker(true);
        self.publish();
        return self.city.tick;
      },
      /** 0.147 (Test): open the Erlebnispark view on the first Tierpark lot. */
      openParkView() {
        for (let i = 0; i < self.city.services.length; i += 1) {
          if (self.city.services[i] === ServiceKind.Tierpark) {
            self.parkView.update(self.city);
            self.parkView.open();
            return self.parkView.isOpen;
          }
        }
        return false;
      },
      /** 0.153 (Test): focus & open the truck info card for the first active (preferring loaded) logistics truck. */
      selectFirstTruck() {
        const s = logisticsOf(self.city);
        const pick = s.trucks.find((t) => t.amount > 0) ?? s.trucks[0];
        if (!pick) return null;
        self.showTruck(pick);
        return { id: pick.id, cargo: pick.cargo, amount: pick.amount, phase: pick.phase };
      },
      /** 0.146 (Test): current logistics state summary. */
      logisticsDebug() {
        const s = logisticsOf(self.city);
        return {
          depots: s.depots.length,
          drivers: s.depots.reduce((sum, d) => sum + d.drivers, 0),
          trucks: s.trucks.length,
          renderedTrucks: self.view.truckCount(),
          totalDeliveries: s.totalDeliveries,
          totalEarned: s.totalEarned,
        };
      },
      /** 0.138.1 (tests): frame the first parked car (false if none is parked). */
      lookAtParked(distance = 20, polar = 0.9) {
        const bay = self.view.parkedBayWorld();
        if (!bay) return false;
        self.camera.target.set(bay.x, 0, bay.z);
        self.camera.distance = distance;
        self.camera.polar = polar;
        self.camera.update(0);
        self.camera.camera.updateMatrixWorld(true);
        return true;
      },
      /** 0.138.1 (tests): fixed look hour on this device (null = live), like the Dev-Menü. */
      previewHour(hour: number | null, weather?: "clear" | "cloud" | "rain" | null) {
        setDevPreview(weather === undefined ? { hour } : { hour, weather });
        if (weather !== undefined) self.view.setWeatherOverride(weather);
      },
      /** 0.138.1 (tests): parking search state. */
      parkingDebug() {
        return self.view.parkingDebug();
      },
      /** Ambient life counts (cars, pedestrians, residents, smoke, birds). */
      life() {
        return self.view.lifeStats();
      },
      /** Swap the current solo city for the look showcase (pop ~280) and keep simulating. */
      showcase(hour = 9) {
        const showcase = buildLookCity(hour);
        self.adoptCity(packCells(showcase.city), buildMeta(showcase.city));
        self.city.gen = showcase.city.gen ? { ...showcase.city.gen } : undefined;
        self.city.tick = hourToTick(hour);
        self.city.progress = undefined;
        refreshUtilities(self.city);
        stepProgress(self.city);
        self.life.reset();
        // The showcase is a still life (no real power grid); keep the sim paused like ?preview=look.
        self.rememberWorker(false);
        self.camera.lookAt(showcase.focusX, showcase.focusZ);
        self.camera.azimuth = 0.58;
        self.camera.polar = 1.02;
        self.camera.lookLift = 10;
        self.camera.setDistance(246);
        self.publish();
        return { population: buildMeta(self.city).stats.population, rank: ensureProgress(self.city).rank };
      },
      forceEvent(id: EventId) {
        const p = ensureProgress(self.city);
        p.seeded = true;
        p.event = { id, at: self.city.tick, until: self.city.tick + EVENT_TIMEOUT };
        self.rememberWorker(false);
        self.publish();
      },
      setProgress(patch: { ach?: number; rank?: number; trade?: number }) {
        const p = ensureProgress(self.city);
        if (patch.ach !== undefined) p.ach = patch.ach;
        if (patch.rank !== undefined) p.rank = patch.rank;
        if (patch.trade !== undefined) p.stats.trade = patch.trade;
        self.rememberWorker(false);
        self.publish();
        return { ach: p.ach, rank: p.rank, event: p.event, challenge: p.challenge, last: p.last };
      },
      progress() {
        return self.city.progress ? JSON.parse(JSON.stringify(self.city.progress)) : null;
      },
      /** Auftragstafel state (deep copy). */
      orders() {
        const board = self.city.progress?.orders;
        return board ? JSON.parse(JSON.stringify(board)) : null;
      },
      /** Fill the order stocks for tests/screenshots. */
      setOrderStock(stock: { food?: number; goods?: number; fish?: number }) {
        const board = ensureBoard(self.city);
        if (stock.food !== undefined) self.city.food = stock.food;
        if (stock.goods !== undefined) board.goods = stock.goods;
        if (stock.fish !== undefined) board.fish = stock.fish;
        self.rememberWorker(false);
        self.publish();
        return { food: self.city.food, goods: board.goods, fish: board.fish };
      },
      /** Paused showcase: advance only the order board (time, production, refills). */
      advanceOrders(ticks = 40) {
        for (let k = 0; k < ticks; k += 1) {
          self.city.tick += 1;
          stepOrders(self.city);
        }
        self.rememberWorker(false);
        self.publish();
        return JSON.parse(JSON.stringify(self.city.progress?.orders ?? null));
      },
      openOrders(open = true) {
        self.orders.toggle(open);
        return self.orders.isOpen();
      },
      chatter(count = 4) {
        return self.life.chatterNow(self.city, buildMeta(self.city), count);
      },
      spotFor(tool: ToolId): { x: number; y: number } | null {
        const kind = SERVICES[tool];
        const center = worldToCell(self.city, self.camera.target.x, self.camera.target.z) ?? { x: self.city.width >> 1, y: self.city.height >> 1 };
        for (let r = 0; r < 30; r += 1) {
          for (let dy = -r; dy <= r; dy += 1) {
            for (let dx = -r; dx <= r; dx += 1) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              const x = center.x + dx;
              const y = center.y + dy;
              if (x < 1 || y < 1 || x >= self.city.width - 1 || y >= self.city.height - 1) continue;
              if (kind && !placeBlockReason(self.city, cellIndex(self.city, x, y), "service", { kind })) return { x, y };
            }
          }
        }
        return null;
      },
      cellIndex(x: number, y: number) {
        return cellIndex(self.city, x, y);
      },
      findService(kind: number): { x: number; y: number } | null {
        for (let i = 0; i < self.city.services.length; i += 1) {
          if (self.city.services[i] === kind) return { x: i % self.city.width, y: Math.floor(i / self.city.width) };
        }
        return null;
      },
      /** Lamps with their power state, plus free lamp spots that touch a powered cell (tests). */
      lampSpots() {
        const city = self.city;
        const lamps: { x: number; y: number; powered: boolean }[] = [];
        const spots: { x: number; y: number }[] = [];
        for (let i = 0; i < city.services.length; i += 1) {
          const x = i % city.width;
          const y = Math.floor(i / city.width);
          if (city.services[i] === ServiceKind.Lamp) lamps.push({ x, y, powered: (city.utility[i] & POWER_BIT) !== 0 });
          else if (spots.length < 40 && !placeBlockReason(city, i, "service", { kind: ServiceKind.Lamp })) {
            const near = [i - 1, i + 1, i - city.width, i + city.width].some((n) => n >= 0 && n < city.services.length && (city.utility[n] & POWER_BIT) !== 0);
            if (near) spots.push({ x, y });
          }
        }
        return { lamps, spots };
      },
      countService(kind: number) {
        let n = 0;
        for (let i = 0; i < self.city.services.length; i += 1) if (self.city.services[i] === kind) n += 1;
        return n;
      },
      openCity(open = true) {
        self.life.toggle(open);
      },
      audioScene() {
        return sampleAudioScene(self.city, self.camera.target.x, self.camera.target.z, self.camera.distance, self.lastStats?.traffic ?? 0, self.playing);
      },
      walkEnter: () => self.enterWalkDefault(),
      walkExit: () => self.walk.exit(),
      huntState: () => ({
        active: self.huntActive,
        scoped: self.huntScoped,
        sneaking: self.huntSneaking,
        stock: self.huntingStore.getStock(),
        totalCaught: self.huntingStore.getTotalCaught(),
        totalPoints: self.huntingStore.getTotalPoints(),
        weaponId: self.huntingStore.getWeaponId(),
        scopeId: self.huntingStore.getScopeId(),
        lureId: self.huntingStore.getLureId(),
        camoId: self.huntingStore.getCamoId(),
        ownedGear: self.huntingStore.getOwnedGear(),
        lureCooldown: self.huntingSim.getLureCooldown(),
        forestAnchors: self.huntingSim.forestAnchorCount,
        animals: self.huntingSim.animals.map((a) => ({ id: a.id, kind: a.kind, x: a.x, y: a.y, z: a.z, state: a.state, yaw: a.yaw })),
      }),
      huntToggle: (on?: boolean) => self.setHunting(on === undefined ? !self.huntActive : on),
      huntScope: (on?: boolean) => { if (!self.huntActive) self.setHunting(true); self.huntScoped = on === undefined ? !self.huntScoped : on; self.walk.setHuntingState({ active: self.huntActive, scoped: self.huntScoped, sneaking: self.huntSneaking }); },
      huntSneak: (on?: boolean) => { if (!self.huntActive) self.setHunting(true); self.huntSneaking = on === undefined ? !self.huntSneaking : on; self.walk.setHuntingState({ active: self.huntActive, scoped: self.huntScoped, sneaking: self.huntSneaking }); },
      huntFire: () => self.fireHuntingShot(),
      huntBuyGear: (id: HuntingGearId) => self.buyHuntGear(id),
      huntEquipGear: (id: HuntingGearId) => self.equipHuntGear(id),
      huntUseLure: () => self.useHuntLure(),
      huntOpenShop: (open = true, tab?: "weapons" | "scopes" | "stealth" | "records") => (open ? self.huntingUi.openShop(tab) : self.huntingUi.closeShop()),
      huntDog: (on?: boolean) => self.toggleHuntDog(on),
      huntStand: () => self.toggleHuntStand(),
      huntBoarRaid: () => self.huntingSim.triggerBoarRaid(self.city),
      huntSpawn: (kind: HuntingAnimalKind, x: number, z: number, yaw = 0) => self.huntingSim.spawnAt(self.city, kind, x, z, yaw),
      huntTeleportForest: () => {
        const a = self.huntingSim.nearestForestAnchor(self.walk.active ? self.walk.x : self.camera.target.x, self.walk.active ? self.walk.z : self.camera.target.z);
        if (!a) return null;
        if (!self.walk.active) self.enterWalkDefault();
        self.walk.x = a.x; self.walk.z = a.z; self.walk.y = streetY(self.city, a.x, a.z) + WALK_EYE;
        return a;
      },
      /** Teleport the walker to the free spot nearest to a city cell (tests, screenshots). */
      walkAt: (cx: number, cy: number, yaw = 0, pitch = -0.06) => {
        const wanted = cellToWorld(self.city, cx, cy);
        const at = cityStart(self.city, wanted.x, wanted.z) ?? wanted;
        self.walk.x = at.x;
        self.walk.z = at.z;
        self.walk.yaw = yaw;
        self.walk.pitch = pitch;
        self.walk.y = streetY(self.city, at.x, at.z) + WALK_EYE;
      },
      walkWorld: (x: number, z: number, yaw = 0, pitch = -0.06) => {
        self.walk.x = x;
        self.walk.z = z;
        self.walk.yaw = yaw;
        self.walk.pitch = pitch;
      },
      walkState: () => {
        const cell = worldToCell(self.city, self.walk.x, self.walk.z);
        let beside = 0;
        if (cell) {
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              if (!inBounds(self.city, cell.x + dx, cell.y + dy)) continue;
              const i = cellIndex(self.city, cell.x + dx, cell.y + dy);
              if ((self.city.levels[i] > 0 && self.city.zones[i] !== Zone.None) || (self.city.services[i] !== ServiceKind.None && self.city.services[i] !== ServiceKind.Lamp)) beside += 1;
            }
          }
        }
        return { cam: self.camera.camera.position.toArray(), active: self.walk.active, x: self.walk.x, z: self.walk.z, y: self.walk.y, yaw: self.walk.yaw, pitch: self.walk.pitch, locked: self.walk.pointerLocked, blocked: cityBlocked(self.city, self.walk.x, self.walk.z), onRoad: !!cell && isRoad(self.city, cellIndex(self.city, cell.x, cell.y)), beside };
      },
      /** The nearest house to the walker and a spot in front of its door (tests, screenshots). */
      walkFacade() {
        let best: { x: number; z: number; sx: number; sz: number; yaw: number; d: number } | null = null;
        for (let y = 0; y < self.city.height; y += 1) {
          for (let x = 0; x < self.city.width; x += 1) {
            const i = cellIndex(self.city, x, y);
            if (self.city.levels[i] <= 0 || self.city.zones[i] === Zone.None || self.city.zones[i] === Zone.Farm) continue;
            const at = cellToWorld(self.city, x, y);
            const d = Math.hypot(at.x - self.walk.x, at.z - self.walk.z);
            if (best && d >= best.d) continue;
            for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
              if (!inBounds(self.city, x + dx, y + dy) || !isRoad(self.city, cellIndex(self.city, x + dx, y + dy))) continue;
              const sx = at.x + dx * 8.2;
              const sz = at.z + dy * 8.2;
              if (cityBlocked(self.city, sx, sz)) continue;
              best = { x: at.x, z: at.z, sx, sz, yaw: Math.atan2(dx, dy), d };
              break;
            }
          }
        }
        if (!best) return null;
        self.walk.x = best.sx;
        self.walk.z = best.sz;
        self.walk.yaw = best.yaw;
        self.walk.pitch = 0.04;
        self.walk.y = streetY(self.city, best.sx, best.sz) + WALK_EYE;
        return { x: best.x, z: best.z, standX: best.sx, standZ: best.sz };
      },
      /** Largest gap between trees/stones and the terrain under them (world units). */
      groundError: () => self.view.groundError(),
      walkBlockedAt: (cx: number, cy: number) => {
        const at = cellToWorld(self.city, cx, cy);
        return cityBlocked(self.city, at.x, at.z);
      },
      dismissUi() {
        self.hud.closeOverlays();
        self.hud.clearToast();
        const quest = document.querySelector<HTMLElement>("#quest");
        if (quest) {
          quest.hidden = true;
          quest.dataset.collapsed = "on";
          document.body.dataset.quest = "collapsed";
        }
        const rail = document.querySelector<HTMLButtonElement>("#toggle-rail");
        if (document.body.dataset.menu === "open") rail?.click();
        if (document.body.dataset.demand === "open") {
          document.querySelector<HTMLButtonElement>("#toggle-demand")?.click();
        }
        const demand = document.querySelector<HTMLElement>("#demand");
        if (demand) demand.style.display = "none";
        const toast = document.querySelector<HTMLElement>("#toast");
        if (toast) toast.hidden = true;
      },
      setOverlay(flags: Partial<OverlayFlags>) {
        self.overlays = { ...self.overlays, ...flags };
        saveOverlays(self.overlays);
        self.hud.setOverlays(self.liveOverlays());
        self.publish();
        const stats = buildMeta(self.city).stats;
        self.hud.setStatus(`Strom ${stats.powerUsed}/${stats.powerCapacity} · Wasser ${stats.waterUsed}/${stats.waterCapacity}`);
      },
      hideCursor() {
        self.hideBuildCursor();
      },
      findPlot(): { x: number; y: number } | null {
        const need = 14;
        for (let y = 18; y < self.city.height - 18; y += 1) {
          for (let x = 18; x < self.city.width - 18; x += 1) {
            let ok = true;
            for (let dy = 0; dy < need && ok; dy += 1) {
              for (let dx = 0; dx < need && ok; dx += 1) {
                const index = cellIndex(self.city, x + dx, y + dy);
                if (self.city.terrain[index] === 1 || isBeach(self.city, index) || adjacentToOcean(self.city, index)) ok = false;
              }
            }
            if (ok) return { x, y };
          }
        }
        return null;
      },
      previewStroke(x0: number, y0: number, x1: number, y1: number, erase = false) {
        self.erasing = erase;
        self.building = true;
        self.anchor = { x: x0, y: y0 };
        self.painted.clear();
        self.denied.clear();
        self.updateStroke({ x: x1, y: y1 });
        self.hoverCell = { x: x1, y: y1 };
        const screen = (window as unknown as { __citylineE2E: { cellScreen: (x: number, y: number) => { x: number; y: number } | null } }).__citylineE2E.cellScreen(x1, y1);
        if (screen) self.paintBuildCursor(screen.x, screen.y);
        self.describe({ x: x1, y: y1 });
        return { cells: self.stroke.length, hint: self.cursorHint(), label: self.cursorLabel() };
      },
      hoverAt(x: number, y: number) {
        const index = cellIndex(self.city, x, y);
        self.statusUntil = 0;
        self.hoverCell = { x, y };
        self.stroke = [index];
        self.strokeComplete = true;
        self.refreshPreview();
        const screen = (window as unknown as { __citylineE2E: { cellScreen: (xx: number, yy: number) => { x: number; y: number } | null } }).__citylineE2E.cellScreen(x, y);
        if (screen) self.paintBuildCursor(screen.x, screen.y);
        self.describe({ x, y });
        return {
          screen,
          reason: placeBlockReason(self.city, index, "build"),
          miss: supplyMissingHint(self.city, index, BUILDINGS.cottage.zone),
          hint: self.cursorHint(),
        };
      },
      census(fresh = false) {
        return self.view.census(self.city, self.overlays, fresh);
      },
      commitStroke() {
        if (!self.building && self.stroke.length === 0) return { ok: false };
        self.building = false;
        self.commit();
        return { ok: true, lines: [...self.city.lines].filter((v) => v !== 0).length };
      },
    };
  }

  /** The map as the server last sent it (changes build on it) and its number. */
  private serverCells: Uint8Array | null = null;
  private serverSeq = -1;

  private tickStorm(dt: number): void {
    // The joined room has not delivered its city yet.
    if (this.mode === "multi" && (this.stormNetLoading || !this.cityReady)) return;
    // Watch for open Sturmwarnung event -> pre-storm evacuation & darkening sky
    const ev = this.city.progress?.event;
    if (ev && (ev.id === "storm" || ev.id === "tornado")) {
      const key = `${ev.id}:${ev.at}`;
      if (key !== this.lastObservedStormEvent) {
        this.lastObservedStormEvent = key;
        this.storm.beginWarning(ev.id, 0);
      }
    } else if (this.storm.phase === "warning" && this.storm.duration === 0) {
      this.storm.startActive(this.storm.kind, false);
    }

    const events = this.storm.step(dt, this.city, this.stormDamage);
    for (const strike of events.newStrikes) {
      this.view.triggerLightningFx(strike);
      playSfx(strike.groundedByRod ? "thunderFar" : "thunder");
    }
    if (events.phaseChanged === "active") {
      this.flash(this.storm.prepared ? "Sturm zieht durch – die Sicherungen halten den gröbsten Schaden ab!" : "Schwerer Sturm über der Stadt! Blitze, Hagel & Hochwasser!");
    } else if (events.phaseChanged === "aftermath") {
      this.flash("Der Sturm zieht ab – riesige Sturmwellen rollen an die Küste zum Surfen!");
    }
    // Automatic construction workers repair lasting storm damage for a cost
    const repResult = stepStormRepairs(dt, this.city, this.stormDamage, this.stormWorkers, (cost) => {
      if (this.city.funds < cost) return false;
      this.city.funds -= cost;
      if (this.mode === "single") {
        const seq = ++this.stormRepairSeq;
        this.stormRepairPending.push({ seq, cost });
        this.worker.postMessage({ t: "stormRepair", seq, cost });
      }
      return true;
    });
    if (repResult.repaired.length > 0) {
      this.flash(`Bauarbeiter haben ${repResult.repaired.length === 1 ? "ein Gebäude" : `${repResult.repaired.length} Gebäude`} repariert.`);
    }
    if (this.stormDamage.count() > 0 || repResult.repaired.length > 0) this.stormSaveDirty = true;
    if (this.mode === "multi") this.sendStormDamage();
    const snap = this.storm.snapshot();
    this.view.setStorm(snap, this.stormDamage.list(), this.stormWorkers);
    this.paintStormPill();
  }

  private paintStormPill(): void {
    const snap = this.storm.snapshot();
    const dmgCount = this.stormDamage.count();
    if (snap.phase === "idle" && dmgCount === 0) {
      if (this.stormPill) this.stormPill.hidden = true;
      this.stormPillKey = "";
      return;
    }
    if (!this.stormPill) {
      const el = document.createElement("div");
      el.id = "storm-pill";
      el.setAttribute("role", "status");
      el.style.cssText =
        "position:fixed;left:12px;bottom:calc(var(--bottom-ui, 86px) + 76px);z-index:26;pointer-events:none;padding:6px 12px;border-radius:999px;" +
        "background:rgba(18,28,42,0.86);color:#eef6ff;font:600 14px/1.3 var(--cl-text);" +
        "border:1px solid rgba(145,195,240,0.38);box-shadow:0 4px 14px rgba(0,0,0,0.28);backdrop-filter:blur(6px);" +
        "max-width:calc(100vw - 24px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
      document.body.appendChild(el);
      this.stormPill = el;
    }
    let text = "";
    if (snap.phase === "warning") {
      text = snap.kind === "tornado" ? "Tornadowarnung · Schutz suchen" : "Sturmwarnung · Bewohner suchen Schutz";
    } else if (snap.phase === "active") {
      const parts = [snap.kind === "tornado" ? "Tornado aktiv!" : snap.prepared ? "Sturm (gesichert)" : "Schwerer Sturm"];
      if (snap.hail > 0.2) parts.push("Hagel");
      if (snap.flood > 0.25) parts.push("Hochwasser");
      if (dmgCount > 0) parts.push(`${dmgCount} Schäden`);
      text = parts.join(" · ");
    } else if (snap.phase === "aftermath") {
      const m = Math.floor(snap.aftermathLeft / 60);
      const s = Math.floor(snap.aftermathLeft % 60);
      text = dmgCount > 0 ? `Sturmwellen ${m}:${String(s).padStart(2, "0")} · Reparatur (${dmgCount})` : `Sturmwellen zum Surfen · ${m}:${String(s).padStart(2, "0")}`;
    } else if (dmgCount > 0) {
      text = `Bauarbeiter reparieren · ${dmgCount} ${dmgCount === 1 ? "Gebäude" : "Gebäude"}`;
    }
    if (text !== this.stormPillKey) {
      this.stormPillKey = text;
      this.stormPill.textContent = text;
    }
    this.stormPill.hidden = !this.cityHudShown();
  }

  private frame(time: number): void {
    if (this.canvasSize?.take()) this.resize();
    this.perf.frame(time, devPrefs().record);
    this.tickPeerPresence();
    const realDt = Math.max(0, Math.min(1, (time - this.lastFrame) / 1000));
    const dt = Math.max(0, Math.min(0.05, (time - this.lastFrame) / 1000));
    this.lastFrame = time;
    // 0.137: everything that lives (cars, people, boats, rides, animals) runs on game time; the camera on real time.
    const simDt = dt * gameSpeed();
    this.wedding.call();
    this.stepTunes(time);
    if (this.parkView.isOpen) {
      // Tierpark level: its own scene; the city waits (the simulation keeps running).
      this.plane.update(dt, this.city);
      this.parkView.frame(dt, simDt);
      // The others no longer see them standing in the city
      this.emitFigure(time);
      this.emitPresence(time, true);
      this.emitRidePresence(time, true);
      this.tickDemoBuddy(time);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    updateRideAudio(null);
    if (this.dive?.active) {
      this.frameDive(dt, time);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    if (this.mineScene?.active) {
      this.frameMine(dt, time);
      this.emitFigure(time);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    if (this.voyage?.active) {
      this.voyage.frame(dt);
      this.emitFigure(time);
      this.emitPresence(time, false);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    if (this.seaworld?.active) {
      this.frameSeaworld(dt, time);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    if (this.homeView?.active) {
      this.frameHome(dt, time);
      requestAnimationFrame((next) => this.frame(next));
      return;
    }
    this.balloon.update(dt, this.city);
    this.callLayer.update(this.city, dt, this.view.nightNow);
    this.crewLayer.update(this.city, dt, this.callLayer);
    this.parked.step(dt);
    this.boatVisit.step(dt);
    if ((this.leftCarsIn -= dt) < 0) {
      this.leftCarsIn = 0.4;
      const own = this.parked.spot;
      const theirs = this.mode === "multi" ? this.callLayer.trucks() : [];
      this.view.leftCars = own ? [own, ...theirs] : theirs;
    }
    this.giveStation(time);
    this.plane.update(dt, this.city);
    this.races.step(dt);
    // Restore what the replay showed, so every ride moves on from its live state
    this.replay.beforeUpdate();
    this.outsideVisibility.restore();
    // Before the start of a race everything stands still
    const ride = this.races.frozen || this.replay.active ? 0.0004 : dt * this.slowRide.factor;
    if (this.wakeWatch.active) this.wakeWatch.step(dt);
    if (this.wakeboardRide.active) {
      this.wakeboardRide.step(dt * (this.replay.active ? 0.0004 : this.slowRide.factor));
    }
    if (this.pierWheel?.active) this.pierWheel.step(dt);
    if (this.fishingMode.active) {
      // Fishing timers follow real time, also on slower devices.
      const fishingDt = Math.max(dt, realDt);
      const count = Math.max(1, Math.ceil(fishingDt / 0.05));
      for (let i = 0; i < count && this.fishingMode.active; i++) this.fishingMode.update(fishingDt / count);
      this.fishingMode.cameraView(this.camera.camera, fishingDt, (x, z) => cityGroundY(this.city, x, z));
    }
    if (this.surfRide.active) {
      this.surfRide.step(dt * (this.replay.active ? 0.0004 : this.slowRide.factor));
    }
    if (this.waterRide.active) this.waterRide.step(ride);
    if (this.view.surfWaves.debug.anyActive) updateWaveDebugReadout();
    this.view.trains.now = Date.now() / 1000;
    if (this.trainRide.active) this.trainRide.step(dt);
    this.view.surfForecast.on = this.view.surfForecast.wanted && !(this.wakeboardRide.active || this.snowboardRide.active || this.skateRide.active || this.pitbikeRide.active || this.surfRide.active || this.waterRide.active || this.landOn);
    this.view.surfWaves.hold = this.surfRide.active;
    this.view.surfForecast.watch = this.surfRide.active && this.surfRide.state.mode === "paddling" ? this.view.surfWaves.nearest(this.surfRide.state.x, this.surfRide.state.z) : null;
    this.view.jetskis.avoid = this.surfRide.active ? this.surfRide.state : this.waterRide.active ? this.waterRide.body : this.wakeboardRide.active ? { x: this.wakeboardRide.state.riderX, z: this.wakeboardRide.state.riderZ } : null;
    this.view.waterPeople.player = this.view.jetskis.avoid;
    this.view.wakeBoats.length = 0;
    if (this.wakeboardRide.active && !this.wakeboardRide.onCable) this.view.wakeBoats.push({ x: this.wakeboardRide.state.boatX, z: this.wakeboardRide.state.boatZ });
    if (this.wakeWatch.active && this.wakeBoat) this.view.wakeBoats.push(this.wakeBoat);
    this.view.friendBoat = this.wakeWatch.active ? { x: this.wakeWatch.state.riderX, z: this.wakeWatch.state.riderZ } : null;
    this.offerPhoto();
    this.view.boatRoutes.cables.friends = this.cableFriends;
    this.view.waterPeople.playerWakes = this.wakeboardRide.active || this.wakeWatch.active;
    if (this.snowboardRide.active) {
      withStillTerrain(this.city, () => this.snowboardRide.step(ride));
    } else if (this.skateRide.active) {
      withStillTerrain(this.city, () => this.skateRide.step(ride));
    } else if (this.excavatorRide.active) {
      this.excavatorRide.step(dt);
    } else if (this.pitbikeRide.active) {
      this.pitbikeRide.update(ride);
    } else if (this.landRide.active) {
      withStillTerrain(this.city, () => {
        this.landRide.step(ride);
        if (!this.replay.active) this.duty.step(ride);
      });
      this.duty.view();
    } else if (this.landGuest.active) {
      // The camera follows once the friends are drawn
    } else {
      if (this.huntActive) this.huntingUi.stepAimStick(ride, this.huntScoped, HUNTING_SCOPE_BY_ID[this.huntingStore.getScopeId()].lookSens);
      this.walk.update(ride);
      if (this.walk.active) {
        const onPierNow = pierDeckY(this.city, this.walk.x, this.walk.z) !== null;
        this.updatePierBoardHud(onPierNow);
        let jumpedOffPier = false;
        if (this.wasOnPier && !onPierNow) {
          const wc = worldToCell(this.city, this.walk.x, this.walk.z);
          if (wc && isWater(this.city, cellIndex(this.city, wc.x, wc.y)) && nearWaveBeach(this.city, this.walk.x, this.walk.z)) {
            const sx = this.walk.x;
            const sz = this.walk.z;
            const carrying = this.walk.carryingBoard;
            const dx = -Math.sin(this.walk.yaw);
            const dz = -Math.cos(this.walk.yaw);
            this.wasOnPier = false;
            this.updatePierBoardHud(false);
            this.walk.exit();
            if (carrying) {
              const aimed = this.aimPierCaveman(sx, sz, dx, dz);
              const deck = pierDeckY(this.city, sx - dx * 3, sz - dz * 3) ?? 5.0;
              this.startSurfing(-1, aimed ? { x: aimed.x, z: aimed.z } : { x: sx, z: sz }, { x: aimed?.x ?? sx, y: deck + 1.1, z: aimed?.z ?? sz, dirX: aimed?.dirX ?? dx, dirZ: aimed?.dirZ ?? dz });
            }
            else this.startSurfing(-1, { x: sx, z: sz });
            jumpedOffPier = true;
          }
        }
        if (!jumpedOffPier && this.walk.active) {
          this.wasOnPier = onPierNow;
          this.frameTalk(dt);
          this.graffiti.step(ride, { x: this.walk.x, z: this.walk.z, y: this.walk.y - WALK_EYE, yaw: this.walk.yaw });
          this.walk.spray(this.graffiti.spraying);
          this.lookForOffer(dt);
          if (!this.walk.high) this.view.coast.walk(this.city, "me", this.walk.x, this.walk.y - WALK_EYE, this.walk.z);
        }
      }
    }
    if (!this.walk.active) {
      this.wasOnPier = false;
      this.updatePierBoardHud(false);
      this.graffiti.leave();
    }
    for (const [id, far] of this.farOfficers) {
      far.step(dt, (x, z) => streetY(this.city, x, z) + snowVisualLiftAt(this.city, x, z));
      if (far.silent > 3) this.dropOfficer(id);
    }
    this.stepHunting(dt);
    this.view.wallTags.update(dt, this.camera.camera.position, () => this.view.solidMeshes());
    this.lookForFinds();
    this.stepReplay(dt);
    const livePose = this.sportPose();
    const liveRide = this.sportRide();
    this.slowRide.blocked = !this.playing || this.photo.active || this.mateCam.active;
    this.slowRide.setRiding(livePose !== null, liveRide, this.replay.ready);
    this.replay.slow = this.slowRide.slow;
    this.replay.offer(livePose !== null && !this.slowRide.blocked && !this.slowRide.custom);
    if (livePose && !this.replay.active) {
      this.slowRide.track(livePose.x, livePose.y, livePose.z);
      this.slowRide.apply(this.camera.camera, livePose.x, livePose.y, livePose.z);
    }
    if (liveRide && !this.replay.active && !this.slowRide.custom) this.outsideVisibility.restore();
    const e = this.camera.camera.matrixWorld.elements;
    if (Math.abs(e[8]!) + Math.abs(e[10]!) > 0.01) this.hud.setCompass(Math.atan2(e[8]!, e[10]!));
    // Leute und Autos sollen merken, wer da unterwegs ist
    this.view.setTraveller(
      this.pitbikeRide.active ? { ...this.pitbikeRide.place, wide: 0.6, foot: false }
        : this.skateRide.active ? { x: this.skateRide.body.x, z: this.skateRide.body.z, wide: 0.4, foot: false }
        : this.landRide.active ? { x: this.landRide.body.x, z: this.landRide.body.z, wide: this.landRide.body.kind === "car" ? 1 : 0.5, foot: false }
        : this.excavatorRide.active ? { x: this.excavatorRide.state.x, z: this.excavatorRide.state.z, wide: 1.7, foot: false }
        : this.walk.active && !this.walk.high ? { x: this.walk.x, z: this.walk.z, wide: 0.35, foot: true }
        : null,
      dt,
    );
    if (this.walk.active) {
      this.walk.hud.classList.toggle(
        "hush",
        this.focus === "cell" || this.cityFb.isOpen || this.parkView.gateOpen || document.body.dataset.zoo === "on",
      );
    }
    this.stepMate(dt);
    this.wedding.step();
    this.stepCamIntro();
    if (this.followCrewId !== null) {
      const pos = this.crewLayer.at(this.followCrewId);
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && this.looksFromAbove) {
        const k = Math.min(1, dt * 4);
        this.camera.target.x += (pos.x - this.camera.target.x) * k;
        this.camera.target.z += (pos.z - this.camera.target.z) * k;
      } else {
        this.followCrewId = null;
        if (!pos) this.flash("Der Einsatz ist vorbei.");
      }
    }
    if (this.followTruckId !== null) {
      const pos = this.view.truckWorldPos(this.followTruckId);
      if (pos) {
        const k = Math.min(1, dt * 6);
        this.camera.target.x += (pos.x - this.camera.target.x) * k;
        this.camera.target.z += (pos.z - this.camera.target.z) * k;
      } else {
        this.followTruckId = null;
      }
    }
    if (!this.pitbikeRide.active && !this.excavatorRide.active && !this.wakeboardRide.active && !this.surfRide.active && !this.waterRide.active && !this.landOn && !this.trainRide.active && !this.snowboardRide.active && !this.skateRide.active && !this.fishingMode.active) {
      if (this.tour.active) {
        this.tour.step(Math.min(dt, 0.1), this.city);
        if (this.tour.view) this.camera.steer(this.tour.view);
        else this.endTour();
      }
      this.camera.update(dt);
    }
    else {
      // Rides move the camera themselves: light, shadows, weather, sounds and people have to come along
      const m = this.camera.camera.matrixWorld.elements;
      const flat = Math.hypot(m[8]!, m[10]!) || 1;
      const at = this.camera.camera.position;
      this.camera.target.set(at.x - (m[8]! / flat) * 7, 0, at.z - (m[10]! / flat) * 7);
    }
    this.emitPresence(time, false);
    this.emitRidePresence(time, false);
    this.emitFigure(time);
    this.emitWaves(time);
    this.emitStreets(time);
    this.offerCompany(time);
    this.stepFriends(time);
    this.stepErrands(time);
    this.view.powerFocus = this.focus === "cell" && this.selected >= 0 && (isPlant(this.city.services[this.selected]) || this.city.services[this.selected] === ServiceKind.Battery) ? this.selected : -1;
    const updateStart = performance.now();
    const figures = this.view.peerFigures;
    figures.ownId = this.playerId ?? "";
    figures.ownJet = this.waterRide.active && this.waterRide.body.kind === "jetski" ? this.waterRide.pose : null;
    if (figures.ownJet || this.jetGuests) this.tellJetGuests();
    figures.ownRide = this.landRide.craft ? { craft: this.landRide.craft, speed: this.landRide.body.speed } : null;
    if (figures.ownRide && this.mode === "multi") this.landRide.guests = figures.guestCount(figures.ownId) + figures.towed(figures.ownId);
    this.view.update(simDt * this.slowRide.factor, this.camera.target);
    if (this.landGuest.active) this.landGuest.step(dt, figures.seat, figures.groundAt);
    this.view.lastUpdateMs = performance.now() - updateStart;
    if ((this.walk.active || this.balloon.active || this.plane.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active) && this.seaPanel.open) this.seaPanel.hide();
    this.callLayer.waterAt = (x, z) => SURF_WATER_Y + this.view.surfWaves.liftAt(x, z);
    this.seaLayer.liftAt ??= this.view.peerFigures.waterAt = (x, z) => this.view.surfWaves.liftAt(x, z);
    this.seaLayer.sight.zoom = this.camera.distance;
    this.signals.zoom = this.walk.active ? 42 : this.camera.distance;
    this.signals.update(dt);
    this.raceLayer.update(this.camera.camera.position);
    this.placeSigns.labels = !this.photo.active && this.looksFromAbove && !this.camera.walking;
    this.stepArrows();
    this.placeSigns.show(this.city.progress?.places);
    this.placeSigns.update(this.camera.camera, this.tall);
    this.homeSigns.labels = this.placeSigns.labels;
    this.homeSigns.show(this.homePlaces());
    this.homeSigns.update(this.camera.camera, this.tall);
    if (this.view.trains.driven.size > 0) this.checkTrainDrivers();
    this.seaLayer.sight.tall = this.tall;
    this.seaLayer.sight.on = !this.walk.active && !this.balloon.active && !this.plane.active && !this.wakeboardRide.active && !this.surfRide.active && !this.waterRide.active && !this.landOn && !this.trainRide.active && !this.snowboardRide.active && !this.skateRide.active && !this.pitbikeRide.active;
    this.seaLayer.update(this.city, dt, this.seaPanel.selected, this.seaDivers(), this.view.currentNight(), this.view.gfxLevel().level === "low");
      this.updatePendingAutoDive();
    this.seaPanel.refresh(this.city, this.myName(), (owner) => this.foreignBoat(owner));
    if (this.radar?.active) {
      if (this.seaPanel.selected < 0) this.radar.stop();
      this.radar.update(dt, this.tall, this.camera.camera.fov);
      if (!this.radar.active) delete document.body.dataset.sonar;
    }
    this.stepVoyage();
    // 0.140: while the opaque sea chart still waits, render every third frame only (warms shaders,
    // leaves the main thread free for the load); full rate again before the crossfade.
    // Behind the loading screen a few frames are enough to warm up the shaders; the rest of the time loads the game
    // Nothing of the town is to be seen behind the drawing table either
    const every = this.painter.isOpen ? 30 : splashCovers() ? 12 : voyageHolding() ? 3 : 1;
    if (this.slowRide.custom && !this.replay.active && !this.slowRide.blocked) {
      const heldPose = this.sportPose();
      if (heldPose) this.slowRide.apply(this.camera.camera, heldPose.x, heldPose.y, heldPose.z);
    }
    this.tickStorm(dt);
    this.view.pins = this.looksFromAbove;
    if (every === 1 || this.voyageTick++ % every === 0) this.view.render(this.camera.camera);
    voyageFrame();
    this.tickDemoBuddy(time);
    this.paintPeerCursors();
    if (this.liftBuilder.active) this.liftBuilder.renderOverlay();
    this.tickCoop(time, dt);
    if (time - this.lastAudioScene > 250) {
      this.lastAudioScene = time;
      if (this.playing) this.hearAnimals(time);
      updateAudioScene(
        sampleAudioScene(this.city, this.camera.target.x, this.camera.target.z, this.camera.distance, this.lastStats?.traffic ?? 0, this.playing),
      );
    }
    const stats = window as Window & { __cityline?: Record<string, unknown> };
    stats.__cityline = {
      frameMs: this.view.lastFrameMs,
      updateMs: this.view.lastUpdateMs,
      syncMs: this.view.lastSyncMs,
      paintedCells: this.view.lastPaintedCells,
      dirtyChunks: this.view.lastDirtyChunks,
      drawCalls: this.view.drawCalls,
      triangles: this.view.triangles,
      geometries: this.view.renderer.info.memory.geometries,
      textures: this.view.renderer.info.memory.textures,
      quality: this.view.gfxLevel().level,
      ready: true,
    };
    requestAnimationFrame((next) => this.frame(next));
  }

  /** "Zu Fuß": pick a street (or other standable tile), then walk at eye height. */
  private beginWalkStart(): boolean {
    if (this.walk.active || this.balloon.active || this.plane.active || this.parkView.isOpen || this.walkStart.open) return false;
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.focus = null;
    this.setTool("inspect");
    this.walkStart.show();
    return true;
  }

  private cancelWalkStart(): void {
    this.walkStart.hide();
    this.view.setHover(this.city, this.hoverCell ? cellIndex(this.city, this.hoverCell.x, this.hoverCell.y) : null);
  }

  /** Current default: a street near where the camera looks. Also used by e2e. */
  private enterWalkDefault(): boolean {
    if (this.walk.active || this.balloon.active || this.plane.active || this.parkView.isOpen) return false;
    const start = cityStreetStart(this.city, this.camera.target.x, this.camera.target.z);
    if (!start) {
      if (this.walkStart.open) this.walkStart.bump("Hier ist kein Platz zum Laufen. Tippe auf eine Straße.");
      else this.flash("Hier ist kein Platz zum Laufen. Schau zuerst auf eine Straße.");
      return false;
    }
    return this.commitWalkStart(start.x, start.z, start.yaw);
  }

  private tryWalkStart(cell: { x: number; y: number } | null): boolean {
    if (!cell) {
      const near = cityStreetStart(this.city, this.camera.target.x, this.camera.target.z);
      if (near) return this.commitWalkStart(near.x, near.z, near.yaw);
      this.walkStart.bump("Hier kann man nicht laufen. Tippe auf eine Straße.");
      return false;
    }
    const exact = cityWalkNear(this.city, cell.x, cell.y, this.camera.azimuth);
    if (exact) return this.commitWalkStart(exact.x, exact.z, exact.yaw);
    const world = cellToWorld(this.city, cell.x, cell.y);
    const fallback = cityStreetStart(this.city, world.x, world.z, 12);
    if (fallback) return this.commitWalkStart(fallback.x, fallback.z, fallback.yaw);
    this.walkStart.bump("Hier kann man nicht laufen. Tippe auf eine Straße.");
    return false;
  }

  /** 0.203: Spawn & ride the 85cc Pitbike freely through the city from Walk/First-Person mode. */
  startCityPitbike(at?: { x: number; z: number; yaw: number }): void {
    const street = at ?? (this.walk.active ? this.walk : cityStreetStart(this.city, this.camera.target.x, this.camera.target.z));
    const startX = street?.x ?? this.camera.target.x;
    const startZ = street?.z ?? this.camera.target.z;
    // Walk yaw 0 looks along -Z; pitbike yaw 0 faces +Z. Never off with the nose against a wall: turn to where the way is free
    const free = (yaw: number): number => {
      let d = 2;
      while (d < 26 && !cityBlocked(this.city, startX + Math.sin(yaw) * d, startZ + Math.cos(yaw) * d, 0.6)) d += 2;
      return d;
    };
    let bikeYaw = (street?.yaw ?? 0) + Math.PI;
    if (free(bikeYaw) < 14) {
      const turns = Array.from({ length: 16 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8));
      const best = turns.map((turn) => ({ turn, score: free(bikeYaw + turn) - Math.abs(turn) })).reduce((a, b) => (b.score > a.score ? b : a));
      bikeYaw += best.turn;
    }
    if (this.walk.active) this.walk.exit();
    this.view.setWalking(true);
    const halfW = (this.city.width * CELL_SIZE) * 0.5 - 3;
    const halfH = (this.city.height * CELL_SIZE) * 0.5 - 3;
    let lastSafeX = startX;
    let lastSafeZ = startZ;
    this.pitbikeRide.start(
      {
        scene: this.view.getScene(),
        camera: this.camera.camera,
        label: "85 ccm Freeride",
        accentColor: 0xd94b26,
        groundAt: (x, z, heading) => {
          const y0 = streetY(this.city, x, z);
          const fx = Math.sin(heading);
          const fz = Math.cos(heading);
          const yAhead = streetY(this.city, x + fx * 1.4, z + fz * 1.4);
          const yBehind = streetY(this.city, x - fx * 1.4, z - fz * 1.4);
          const slopePitch = Math.atan2(yAhead - y0, 1.4);
          // Cresting a hill (rising behind, dropping ahead) launches the pitbike into the air!
          const crest = (y0 - yBehind) > 0.16 && (yAhead - y0) < (y0 - yBehind) - 0.10;
          // Whoops only make it hop, the wheels stay close to the ground
          const hump = crest ? streetPiecesOn(this.city, x, z).find((p) => p.k === "dirtwhoops" || p.k === "dirtroll")?.k : undefined;
          const launch = crest ? (hump ? (hump === "dirtroll" ? 0.7 : 0.27) : Math.min(1.3, 0.55 + (y0 - yBehind) * 1.6)) : 0;
          return { y: y0, launch, slopePitch };
        },
        clampPos: (nx, nz) => {
          const cx = Math.max(-halfW, Math.min(halfW, nx));
          const cz = Math.max(-halfH, Math.min(halfH, nz));
          const cell = worldToCell(this.city, cx, cz);
          if (cell && isWater(this.city, cellIndex(this.city, cell.x, cell.y)) && !isRoad(this.city, cellIndex(this.city, cell.x, cell.y))) {
            return { x: lastSafeX, z: lastSafeZ };
          }
          const at = glide((x, z) => cityBlocked(this.city, x, z), { x: lastSafeX, z: lastSafeZ }, cx, cz);
          lastSafeX = at.x;
          lastSafeZ = at.z;
          return at;
        },
        viewBlocked: (x, y, z) => y < cityGroundY(this.city, x, z) + 6 && cityBlocked(this.city, x, z, 0.9),
        onExit: (ex, ez, exitYaw) => {
          this.commitWalkStart(ex, ez, exitYaw);
        },
      },
      startX,
      startZ,
      bikeYaw,
      "3p",
    );
  }

  /** 0.206: Launch Wakeboarding on the open water next to the selected Harbor. */
  startWakeboarding(harborCell: number, wanted: WakeRole = "rider", around?: { x: number; z: number }, route: BoatRoute | null = null): void {
    if (route && routeProblem(route.points, [], (x, z, room) => waterAround(this.city, x, z, room))) return this.flash("Auf dieser Strecke ist jetzt Land im Weg. Ändere sie zuerst.");
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.seaPanel.hide();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    const riderConfig = this.ownAvatar();
    const online = !!this.socket?.connected && this.mode === "multi";
    const trial: WakeSeats = { ...this.wakeSeats };
    const role = online ? takeWakeSeat(trial, { id: this.playerId, name: this.hud.playerName() }, wanted) : wanted;
    if (!role) {
      this.flash("Boot und Seil sind gerade besetzt. Schau zu oder warte kurz.");
      return;
    }
    const partnerThere = online && !!(trial.driver && trial.rider);
    if (partnerThere && role !== wanted) this.flash(role === "driver" ? "Am Seil ist schon jemand. Du fährst das Boot." : "Das Boot hat schon einen Fahrer. Du bist am Seil.");
    this.wakeWatch.stop(false);
    this.wakeHarbor = harborCell;
    this.wakeboardRide.start(
      {
        scene: this.view.getScene(),
        camera: this.camera.camera,
        canvas: this.canvas,
        city: this.city,
        harborCell,
        around,
        route,
        routeById: (id) => this.city.progress?.routes?.find((entry) => entry.id === id) ?? null,
        park: () => this.view.boatRoutes.park,
        swell: (x, z) => this.view.surfWaves.swellAt(x, z),
        jets: this.jetTow,
        riderConfig,
        crew: online ? this.wakeCrewFor(trial, role) : { role, driver: null, rider: null },
        startBoat: partnerThere ? this.wakeBoat : null,
        onPose: (pose) => {
          if (this.mode === "multi" && this.socket?.connected) this.socket.emit("wakePose", pose);
        },
        onSwap: () => {
          if (this.mode !== "multi" || !this.socket?.connected) return false;
          this.socket.emit("wakeSwap");
          return true;
        },
        onEnd: () => {
          this.socket?.emit("wakeSeat", { role: "none" });
        },
        onExit: (bx, bz) => {
          this.camera.lookAt(bx, bz);
          this.camera.update(0);
        },
      },
      "3p",
    );
    if (online) this.socket?.emit("wakeSeat", { role });
  }

  private readonly cableFriends = (): { x: number; y: number; z: number }[] => (this.mode === "multi" ? this.view.peerFigures.cableRiders().filter((rider) => rider.speed > 3) : []);

  private cableMates(route: BoatRoute): { id: string; name: string }[] {
    const path = cablePath(route.points);
    return this.mode === "multi" ? this.view.peerFigures.cableRiders().filter((rider) => pathNear(path, rider.x, rider.z).dist < 15) : [];
  }

  /** Onto the cable park: from the dock with the next carrier, alone or beside a friend. */
  private startCable(route: BoatRoute, start: { jump: boolean; ski: boolean; mate: string | null }): void {
    if (!route.cable) return;
    if (routeProblem(route.points, [], (x, z, room) => waterAround(this.city, x, z, room), true)) return this.flash("Unter dem Seil ist jetzt Land. Ändere die Anlage zuerst.");
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.seaPanel.hide();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.wakeWatch.stop(false);
    const { cables } = this.view.boatRoutes;
    const friend = start.mate ? this.cableMates(route).find((mate) => mate.id === start.mate) : undefined;
    const cable: CableRide = {
      path: cablePath(route.points),
      start: cableStart(route.points),
      side: dockOffset(route.points),
      speed: CABLE_SPEEDS[route.cable.speed]!.speed,
      jump: start.jump,
      ski: start.ski,
      mate: friend ? { name: friend.name, at: () => this.view.peerFigures.cableRiders().find((rider) => rider.id === friend.id) ?? null } : null,
      next: () => cables.next(route.id),
      tell: (s) => { cables.player = s === null ? null : { id: route.id, s }; },
    };
    this.wakeboardRide.start({
      scene: this.view.getScene(),
      camera: this.camera.camera,
      canvas: this.canvas,
      city: this.city,
      harborCell: -1,
      cable,
      boatController: new CableTow(cable),
      park: () => this.view.boatRoutes.park,
      swell: (x, z) => this.view.surfWaves.swellAt(x, z),
      riderConfig: this.ownAvatar(),
      crew: { role: "rider", driver: null, rider: null },
      onExit: (x, z) => {
        this.camera.lookAt(x, z);
        this.camera.update(0);
      },
    }, "3p");
  }

  private wakeCrewFor(seats: WakeSeats, role: WakeRole | "watch"): WakeCrew {
    const ask = seats.swapAsk;
    return {
      role,
      driver: role === "driver" ? null : seats.driver?.name ?? null,
      rider: role === "rider" ? null : seats.rider?.name ?? null,
      riderLook: role !== "rider" && seats.rider ? this.lookOf(seats.rider.id) : null,
      swap: !ask || role === "watch" ? null : ask === this.playerId ? "out" : "in",
    };
  }

  /** The room says who drives and who rides. */
  private receiveWakeSeats(seats: WakeSeats): void {
    this.wakeSeats = seats;
    const role = wakeRoleOf(seats, this.playerId);
    if (this.wakeboardRide.active) {
      if (this.wakeboardRide.onCable) return;
      if (role) this.wakeboardRide.setCrew(this.wakeCrewFor(seats, role));
      else if (seats.driver && seats.rider) {
        this.wakeboardRide.stop(true);
        this.flash("Boot und Seil sind gerade besetzt.");
      }
      return;
    }
    if (!seats.driver && !seats.rider) {
      this.wakeWatch.stop(false);
      this.wakeBoat = null;
    } else if (this.wakeWatch.active) {
      this.wakeWatch.setCrew(this.wakeCrewFor(seats, "watch"));
    }
  }

  /** Jetskis of friends, for the rope. */
  private readonly jetTow = {
    near: (x: number, z: number) => (this.mode === "multi" ? this.view.peerFigures.jetski(x, z) : null),
    at: (id: string) => this.view.peerFigures.jet(id),
  };
  private jetGuests = "";

  /** Tells the driver of a jetski who hangs on the rope. */
  private tellJetGuests(): void {
    const names = this.mode === "multi" && this.view.peerFigures.ownJet ? this.view.peerFigures.onJet(this.playerId) : [];
    if (this.view.peerFigures.ownJet && this.wakeBoat?.jet === this.playerId && this.wakeSeats.rider) names.push(this.wakeSeats.rider.name);
    const now = names.join(" und ");
    if (now === this.jetGuests) return;
    if (now) this.flash(`${now} ${names.length > 1 ? "hängen" : "hängt"} an deiner Leine.`);
    else if (this.view.peerFigures.ownJet) this.flash(`${this.jetGuests} hat losgelassen.`);
    this.jetGuests = now;
  }

  private receiveWakePose(pose: WakePosePayload): void {
    if (pose.boat) this.wakeBoat = pose.boat;
    if (this.wakeboardRide.active) {
      if (this.wakeboardRide.onCable) return;
      this.wakeboardRide.receivePose(pose);
      return;
    }
    if (!this.wakeWatch.active) {
      // Partners are on the water: show them from the first boat position on
      if (!this.wakeBoat || (!this.wakeSeats.driver && !this.wakeSeats.rider)) return;
      this.wakeWatch.start({
        scene: this.view.getScene(),
        camera: this.camera.camera,
        canvas: this.canvas,
        city: this.city,
        harborCell: this.wakeHarbor,
        crew: this.wakeCrewFor(this.wakeSeats, "watch"),
        startBoat: this.wakeBoat,
        swell: (x, z) => this.view.surfWaves.swellAt(x, z),
        jets: this.jetTow,
        onExit: () => {},
      });
    }
    this.wakeWatch.receivePose(pose);
  }

  /** 0.210: Launch 3D Surfing Mode on the coastal breaking waves off the island. */
  startSurfing(harborCell: number, near?: { x: number; z: number }, caveman?: { x: number; y: number; z: number; dirX: number; dirZ: number }): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.seaPanel.hide();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.view.surfWaves.sync(this.city);
    const start = near ?? (harborCell >= 0 ? cellToWorld(this.city, harborCell % this.city.width, Math.floor(harborCell / this.city.width)) : null);
    const sim = start ? this.view.surfWaves.nearest(start.x, start.z) : this.view.surfWaves.sim;
    if (!sim) {
      this.flash("Rund um diese Insel bricht gerade keine Welle.");
      return;
    }
    const riderConfig = this.ownAvatar();
    this.surfRide.start(
      {
        scene: this.view.getScene(),
        camera: this.camera.camera,
        canvas: this.canvas,
        city: this.city,
        sim,
        sims: this.view.surfWaves.sims,
        harborCell,
        riderConfig,
        startAt: near,
        caveman,
        seat: this.mode === "multi" ? this.playerSlot : 0,
        tow: this.jetTow,
        onExit: (sx, sz) => {
          this.camera.lookAt(sx, sz);
          this.camera.update(0);
        },
      },
    );
  }

  /** Jetski, dolphin, kite or sailing boat, from a place on the water or the closest one. */
  private startWaterRide(kind: WaterKind, near: { x: number; z: number } = this.camera.target, facing?: number): void {
    this.view.surfWaves.sync(this.city);
    // The boat goes on exactly where it was left
    const at = kind === "boat" && facing !== undefined && boatWater(this.city, this.view.surfWaves).free(near.x, near.z) ? near : openWaterNear(this.city, this.view.surfWaves, near.x, near.z);
    if (!at) {
      this.flash("Hier ist weit und breit kein offenes Wasser.");
      return;
    }
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.seaPanel.hide();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.setTool("inspect");
    this.hud.hideInspect();
    const out = Math.atan2(at.x, at.z);
    // With the wind from the side a sail pulls at once
    const wind = windDirAt(this.city.tick);
    const side = Math.atan2(-Math.sin(wind), Math.cos(wind));
    const yaw = facing ?? (WATER_KINDS[kind].wind ? (Math.cos(side - out) >= 0 ? side : side + Math.PI) : out);
    if (kind === "boat") this.boatVisit.take();
    const aside = kind === "boat" ? 0 : this.besideFriends();
    this.view.setWalking(true);
    this.waterRide.begin(kind, {
      scene: this.view.getScene(),
      camera: this.camera.camera,
      city: this.city,
      surf: this.view.surfWaves,
      avatar: this.ownAvatar(),
      at: { x: at.x + aside, z: at.z, yaw },
      night: () => this.view.nightNow,
      park: () => this.view.boatRoutes.park,
      onStop: (x, z) => {
        // On a visit the boat waits where it is, at home it goes back to the harbour
        if (kind === "boat" && this.visiting) this.boatVisit.moor({ x, z, yaw: this.waterRide.body.yaw });
        this.view.setWalking(false);
        this.camera.lookAt(x, z);
        this.camera.update(0);
        this.paintGuestBar();
      },
    });
    this.paintGuestBar();
  }

  /** 0.207: Launch 3D Snowboard Mode (1P & 3P) from any Sessellift, Berghütte or Verleih. */
  startSnowboarding(anchorCell: number, rideLift = false, at?: { x: number; z: number }, run = 0): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.seaPanel.hide();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    const profile = listProfiles(localStorage).find((p) => p.id === this.profileId);
    this.snowboardRide.start(this.view.getScene(), this.camera.camera, this.city, anchorCell, {
      avatar: this.ownAvatar(),
      playerId: this.playerId ?? "local",
      playerName: profile?.name ?? "Spieler",
      aside: this.besideFriends(),
      rideLift,
      run,
      startAt: at,
      ...(rideLift && at ? { boardAt: at } : {}),
      liftSeats: () => (this.mode === "multi" ? this.view.peerFigures.liftSeats() : []),
      onTransfer: (to) => this.startSnowboarding(to.lift, true, to.at),
      treat: this.skiTreat,
      towBy: (x, z, reach) => (this.mode === "multi" ? this.view.peerFigures.sled(x, z, reach) : null),
      onPose: (pose) => {
        if (this.socket && this.socket.connected) {
          this.ownPoseSentAt = performance.now();
          this.socket.emit("snowboard", { ...pose, board: sportGoals.worn });
        }
      },
      onDismount: (x, z, yaw, swam) => {
        // Off the board and on foot, right where the rider stopped
        this.camera.lookAt(x, z);
        // Walk yaw 0 looks along -Z, the board counts from +Z
        if (this.commitWalkStart(x, z, yaw + Math.PI)) this.hud.setMenuOpen(false);
        if (swam) this.flash("Ans Ufer geschwommen. Du läufst an der Küste weiter.");
      },
      onStop: () => {
        const s = this.snowboardRide.state;
        this.camera.lookAt(s.x, s.z);
        this.camera.update(0);
      },
    });
  }

  /** Everyone in a shared city has a place of their own at a start: metres to the side of the middle. */
  private besideFriends(): number {
    return this.mode === "multi" ? [0, 2.4, -2.4, 4.8][this.playerSlot % 4]! : 0;
  }

  /** Drop in at the edge of a skate park, looking over the slab. */
  private skateAt(cell: number): void {
    const site = skateSite(this.city, cell);
    let best = { x: 0, z: 0, yaw: 0, room: -1 };
    // The longest free way on the slab
    for (let x = -18; x <= 18; x += 1) {
      for (let z = -12; z <= 12; z += 2) {
        for (const yaw of [0, Math.PI]) {
          const way = Math.cos(yaw);
          let room = 0;
          while (room < 14 && Math.abs(z + way * room) <= 18 && skateHeight(site.pieces, x, z + way * room) === 0) room += 1;
          room -= Math.abs(x) * 0.06;
          if (room > best.room) best = { x, z, yaw, room };
        }
      }
    }
    const aside = this.besideFriends();
    for (const x of [best.x + aside, best.x - aside]) {
      if (Math.abs(x) > 18 || skateHeight(site.pieces, x, best.z) !== 0) continue;
      best.x = x;
      break;
    }
    this.startSkating(site.x + best.x, site.z + best.z, best.yaw);
  }

  /** The first petrol station is a present for the city, as soon as it has streets. */
  private giveStation(time: number): void {
    if (time < this.giftAt) return;
    this.giftAt = time + 20_000;
    if (!this.playing || this.playKind === "level" || !this.activeCityId || this.city.progress?.gasGift || (this.mode === "multi" && !this.socket)) return;
    // Before there are enough streets nobody hears about it
    if (!this.city.services.includes(ServiceKind.GasStation) && giftSpot(this.city) === -1) return;
    const got = this.applyLocal({ type: "fuel", act: "gift", cell: 0, litres: 0 }, true);
    const cell = got.ok ? got.applied[0] : undefined;
    if (cell === undefined) return;
    const { x, y } = cellCoords(this.city, cell);
    const at = cellToWorld(this.city, x, y);
    this.bell.add({ icon: "gift", title: "Eure erste Tankstelle", text: "Ein Geschenk für die Stadt. Antippen und hinschauen", open: () => { this.exitSpecialModes(); this.camera.focusNear(at.x, at.z, 70); } });
    this.flash("Geschenk für die Stadt: eine Tankstelle!");
  }

  /** Off with car, BMX or snowmobile; `at.yaw` as for walking (0 looks along -Z). */
  startLandRide(kind: LandKind, at?: { x: number; z: number; yaw: number }, duty?: number, truck?: { model: number; then?: "unload" | "load" }): void {
    const from = at ?? (this.walk.active ? { x: this.walk.x, z: this.walk.z, yaw: this.walk.yaw } : cityStreetStart(this.city, this.camera.target.x, this.camera.target.z));
    if (!from) return void this.flash("Hier ist kein Platz zum Losfahren.");
    let { x, z } = from;
    if (kind === "car" && !truck) {
      // Not into a car that is just passing: a few metres along the road instead
      const [s, c] = [Math.sin(from.yaw), Math.cos(from.yaw)];
      const spot = (d: number): [number, number] => [from.x + s * d, from.z + c * d];
      const step = [0, 6, -6, 12, -12].find((d) => (d === 0 || !cityBlocked(this.city, ...spot(d), 1.2)) && [d - 3, d, d + 3].every((e) => !this.view.carAt(...spot(e)))) ?? 0;
      x += s * step;
      z += c * step;
    }
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.setTool("inspect");
    this.hud.hideInspect();
    // Never off with the nose against a wall: turn to where the way is free
    const free = (yaw: number): number => {
      let d = 2;
      while (d < 30 && !cityBlocked(this.city, x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, 0.8)) d += 2;
      return d;
    };
    let yaw = from.yaw + Math.PI;
    if (!truck && free(yaw) < 18) yaw = Array.from({ length: 16 }, (_, k) => yaw + (k * Math.PI) / 8).reduce((a, b) => (free(b) > free(a) + 1 ? b : a));
    if (kind === "car") this.parked.clear();
    this.view.setWalking(true);
    this.landRide.begin(kind, {
      scene: this.view.getScene(),
      camera: this.camera.camera,
      city: () => this.city,
      avatar: this.ownAvatar(),
      at: { x, z, yaw },
      night: () => this.view.nightNow,
      traffic: (px, pz) => this.duty.carAt(px, pz) ?? this.view.carAt(px, pz),
      ...(duty !== undefined ? { duty } : {}),
      ...(truck ? { truck } : {}),
      onFuel: (act, cell, litres) => void this.applyLocal({ type: "fuel", act, cell, litres }, true),
      onUnload: (spot) => this.onToBike(spot),
      onHit: (hard, car) => {
        this.duty.bumped(hard);
        if (!car || hard < 0.6 || kind !== "car" || duty !== undefined || this.duty.active || performance.now() - this.fledAt < 240_000 || !this.city.services.includes(ServiceKind.Police)) return;
        this.fledAt = performance.now();
        this.flash("Das hat die Polizei gesehen. Häng sie ab!");
        this.duty.flee();
      },
      street: this.solids,
      onStop: (px, pz, dir, spot) => {
        // Out on the left side, the pickup waits
        if (spot) this.parked.park(spot);
        this.landDone(px + (spot ? Math.cos(dir) * 1.9 : 0), pz - (spot ? Math.sin(dir) * 1.9 : 0), dir);
      },
    });
  }

  /** From the pickup straight onto the motocross bike. */
  private onToBike(spot: TruckSpot): void {
    this.landRide.stop(false);
    this.view.setWalking(false);
    this.parked.park(spot);
    this.startCityPitbike(behindTruck(spot));
  }

  /** Out of the car and on foot. */
  private landDone(x: number, z: number, dir: number): void {
    this.duty.stop();
    this.view.setWalking(false);
    this.camera.lookAt(x, z);
    const spot = cityBlocked(this.city, x, z, 0.35) ? cityStreetStart(this.city, x, z, 14) : { x, z };
    if (spot && this.commitWalkStart(spot.x, spot.z, dir + Math.PI)) this.hud.setMenuOpen(false);
  }

  /** Get in with a friend, or hang on behind their snowmobile. */
  private rideAlong(host: string, name: string): void {
    this.exitSpecialModes({ closePark: true });
    this.setTool("inspect");
    this.hud.hideInspect();
    this.view.setWalking(true);
    this.view.peerFigures.groundAt = (x, z) => cityGroundY(this.city, x, z) + snowVisualLiftAt(this.city, x, z);
    this.view.peerFigures.rideWith(host, this.ownAvatar() ?? defaultAvatarForSeed(this.myName()));
    this.landGuest.begin(host, name, this.camera.camera, (why) => {
      const { at, yaw } = this.landGuest;
      this.view.peerFigures.rideWith(null, defaultAvatarForSeed(""));
      this.landDone(at.x, at.z, yaw);
      if (why) this.flash(why);
    });
  }

  startSkating(x: number, z: number, yaw: number): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.setTool("inspect");
    this.hud.hideInspect();
    const profile = listProfiles(localStorage).find((p) => p.id === this.profileId);
    this.view.setWalking(true);
    this.skateRide.begin(this.view.getScene(), this.camera.camera, this.city, { x, z, yaw }, {
      street: this.solids,
      avatar: this.ownAvatar(),
      playerId: this.playerId ?? "local",
      playerName: profile?.name ?? "Spieler",
      onShow: (px, pz) => this.view.applaud(px, pz),
      onPose: (pose) => {
        if (this.socket?.connected) {
          this.ownPoseSentAt = performance.now();
          this.socket.emit("snowboard", { ...pose, board: sportGoals.worn });
        }
      },
      onDismount: (px, pz, dir) => {
        this.view.setWalking(false);
        this.camera.lookAt(px, pz);
        // Walk yaw 0 looks along -Z, the board counts from +Z
        if (this.commitWalkStart(px, pz, dir + Math.PI)) this.hud.setMenuOpen(false);
      },
      onStop: () => {
        const { x: px, z: pz } = this.skateRide.body;
        this.view.setWalking(false);
        this.camera.lookAt(px, pz);
        this.camera.update(0);
      },
    });
  }

  private buildSkatepark(cell: number): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    const layer = this.view.skateparks;
    const site = skateSite(this.city, cell);
    const ray = new THREE.Raycaster();
    const at = new THREE.Vector2();
    const frame = (ext: SkateExt): void => {
      const wide = window.innerWidth > 900;
      const b = skateBounds(ext);
      const corners = [b.x0 - 5, b.x1 + 5].flatMap((x) => [b.z0 - 5, b.z1 + 5].map((z) => new THREE.Vector3(site.x + x, site.y, site.z + z)));
      const low = document.querySelector<HTMLElement>(".sk-build-low")!.getBoundingClientRect();
      // Steep and almost straight on: houses next door hide less and the square fills the picture
      this.camera.azimuth = 0.3;
      this.camera.polar = 0.5;
      this.camera.frame(corners, { left: -0.95, right: 0.95, bottom: 1.02 - (low.top / window.innerHeight) * 2, top: wide ? 0.8 : 0.68 }, 34, 0.5);
    };
    this.skateBuildCell = cell;
    this.skateBuilder.open(site.pieces, site.ext, {
      canvas: this.canvas,
      funds: () => this.city.funds,
      pick: (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        at.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
        ray.setFromCamera(at, this.camera.camera);
        return layer.pick(this.city, cell, ray.ray);
      },
      show: (pieces, ext, chosen, pulls) => {
        this.view.showSkateDraft(this.city, cell, pieces, ext);
        layer.setMark(this.city, cell, chosen);
        layer.setPulls(this.city, cell, pulls ? ext : null);
      },
      problem: (ext) => skateExtProblem(this.city, cell, ext),
      frame,
      others: () => [...this.skateDrafts.values()].filter((d) => d.cell === cell),
      tell: (draft) => this.tellSkateDraft(cell, draft),
      save: (pieces, ext, base) => this.applyLocal({ type: "skatepark", index: cell, pieces, ext, base }).ok,
      close: (ride) => {
        this.skateBuildCell = -1;
        if (ride) this.skateAt(cell);
        else this.showCell(cellCoords(this.city, cell));
      },
    });
    frame(site.ext);
  }

  /** Ramps and rails anywhere in the city. kind: put one down right away; at: take the one standing there into the hand. */
  private buildStreet(kind: SkateKind | null, at?: { x: number; z: number }, wake = false): void {
    if (this.skateBuilder.active && this.skateBuildCell === STREET_BUILD) {
      if (kind) this.skateBuilder.start(kind);
      return;
    }
    // Earth for the bike or ramps for the board: what the menu or the piece just tapped says
    const found = at ? streetPiecesOn(this.city, at.x, at.z).find((p) => overPiece(p, at.x, at.z))?.k : undefined;
    const dirt = SKATE_SHAPES[kind ?? found ?? "rail"].dirt === true;
    wake = wake || isWakeStreet(found ?? "rail");
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    // From high up a rail is a thin line
    this.camera.returnTo(this.camera.target.x, this.camera.target.z, Math.min(this.camera.distance, STREET_VIEW));
    // From steep above, otherwise houses hide the street
    this.camera.polar = Math.min(this.camera.polar, 0.5);
    this.camera.update(0);
    this.skateBuildCell = STREET_BUILD;
    const [w, d] = [(this.city.width * CELL_SIZE) / 2, (this.city.height * CELL_SIZE) / 2];
    this.skateBuilder.open(this.city.progress?.street ?? [], NO_EXT, {
      canvas: this.canvas,
      funds: () => this.city.funds,
      pick: (x, y) => this.pickWorldPoint(x, y),
      show: (pieces, _ext, chosen, _pulls, blocked) => this.view.showStreetDraft(this.city, pieces, chosen, blocked),
      problem: () => null,
      frame: () => undefined,
      others: () => [...this.skateDrafts.values()].filter((d) => d.cell === STREET_BUILD),
      tell: (draft) => this.tellSkateDraft(STREET_BUILD, draft),
      street: {
        dirt,
        wake,
        bounds: { x0: -w, z0: -d, x1: w, z1: d },
        problem: (piece) => streetProblem(this.city, piece) ?? (pieceSpots(piece).some((s) => this.solids.at(s.x, s.z)) ? "Hier steht etwas im Weg." : null),
        // From steep above, the way `look` shows it
        seen: (x, z) => {
          const y = streetY(this.city, x, z);
          const [sin, cos] = [Math.sin(this.camera.azimuth), Math.cos(this.camera.azimuth)];
          for (const side of [-3, 0, 3]) {
            for (let t = 2; t < 24; t += 2) {
              if (this.solids.roofAt(x + sin * t + cos * side, z + cos * t - sin * side) > y + t * 1.1) return false;
            }
          }
          return true;
        },
        look: (piece) => {
          const target = this.camera.target;
          if (Math.hypot(piece.x - target.x, piece.z - target.z) > 9 || window.innerWidth < 760) this.sightStreetPiece(piece.x, piece.z, NEW_PIECE_VIEW);
        },
      },
      save: (pieces, _ext, base) => this.applyLocal({ type: "street", ...skateDiff(base.pieces, pieces) }).ok,
      close: (ride) => {
        this.skateBuildCell = -1;
        if (ride) this.skateStreet(dirt);
      },
    });
    if (kind) this.skateBuilder.start(kind);
    else if (at) {
      this.skateBuilder.choose(at.x, at.z);
      this.sightStreetPiece(at.x, at.z);
    }
  }

  /** On a phone the panel would cover the piece in the hand. */
  private sightStreetPiece(px: number, pz: number, from = 34): void {
    const low = document.querySelector<HTMLElement>(".sk-build-low")!.getBoundingClientRect();
    const y = streetY(this.city, px, pz);
    const around = [-6, 6].flatMap((x) => [-6, 6].map((z) => new THREE.Vector3(px + x, y, pz + z)));
    this.camera.frame(around, { left: -0.95, right: 0.95, bottom: 1.02 - (low.top / window.innerHeight) * 2, top: window.innerWidth > 900 ? 0.8 : 0.6 }, from, 0.5);
  }

  /** Off to the free ramp nearest to the middle of the picture, with some run-up. */
  private skateStreet(dirt = false): void {
    const eye = this.camera.target;
    const piece = streetPieces(this.city).filter((p) => !dirt || (SKATE_SHAPES[p.k].dirt && p.k !== "dirtgate")).sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))[0];
    if (!piece) return dirt ? this.startCityPitbike() : this.startSkating(eye.x, eye.z, this.camera.azimuth + Math.PI);
    const runUp = dirt ? 20 : 9;
    let best = { x: piece.x, z: piece.z, yaw: 0, room: -1 };
    for (const turn of [0, Math.PI]) {
      const yaw = (piece.r * Math.PI) / 4 + turn;
      const from = SKATE_SHAPES[piece.k].d / 2;
      let room = 0;
      const at = (r: number): [number, number] => [piece.x - Math.sin(yaw) * (from + r), piece.z - Math.cos(yaw) * (from + r)];
      while (room < runUp && !cityBlocked(this.city, ...at(room + 1), 0.4) && streetTop(this.city, ...at(room + 1)) === 0) room += 1;
      // Ramps are only fun from the low side
      if (room - (turn ? 3 : 0) > best.room) best = { x: at(room)[0], z: at(room)[1], yaw, room: room - (turn ? 3 : 0) };
    }
    if (dirt) this.startCityPitbike({ x: best.x, z: best.z, yaw: best.yaw - Math.PI });
    else this.startSkating(best.x, best.z, best.yaw);
  }

  private skateBuildCell = -1;
  /** Who else is building in which park, with what is not saved yet. */
  private readonly skateDrafts = new Map<string, { cell: number; name: string; draft: SkateDraft; at: number }>();
  private skateTold = { text: "", at: 0, late: 0 };

  /** Own unsaved change for the others, at most ten a second, the last one always. */
  private tellSkateDraft(cell: number, draft: SkateDraft | null): void {
    if (this.mode !== "multi" || !this.socket?.connected) return;
    const told = this.skateTold;
    const text = draft ? JSON.stringify(draft) : "";
    if (text === told.text) return;
    window.clearTimeout(told.late);
    const send = (): void => {
      told.at = performance.now();
      told.text = text;
      this.socket?.emit("peer", { k: "s", cell, draft });
    };
    const wait = told.at + 110 - performance.now();
    if (wait <= 0) send();
    else told.late = window.setTimeout(send, wait);
  }

  private receiveSkateDraft(playerId: string, name: string, cell: number, draft: SkateDraft | null): void {
    const old = this.skateDrafts.get(playerId);
    if (draft) this.skateDrafts.set(playerId, { cell, name, draft, at: performance.now() });
    else if (!this.skateDrafts.delete(playerId)) return;
    if (old && old.cell !== cell) this.drawSkateDrafts(old.cell);
    this.drawSkateDrafts(cell);
  }

  private drawSkateDrafts(cell: number): void {
    if (this.skateBuilder.active) {
      if (this.skateBuildCell === cell) this.skateBuilder.refresh();
      return;
    }
    const drafts = [...this.skateDrafts.values()].filter((d) => d.cell === cell);
    if (cell === STREET_BUILD) {
      const street = drafts.reduce<readonly SkatePiece[]>((all, { draft }) => mergeSkate(all, draft), this.city.progress?.street ?? []);
      return this.view.showStreetDraft(this.city, drafts.length > 0 ? street : null, null);
    }
    if (drafts.length === 0 || this.city.services[cell] !== ServiceKind.Skatepark) return this.view.showSkateDraft(this.city, cell, null);
    let pieces = skatePieces(this.city, cell);
    let ext = skateExt(this.city, cell);
    for (const { draft } of drafts) {
      pieces = mergeSkate(pieces, draft);
      if (draft.ext) ext = draft.ext;
    }
    this.view.showSkateDraft(this.city, cell, pieces, ext);
  }

  private readonly reefCard = new ReefCard();

  /** Choose the wave of a beach: the closest one first, `kind` already picked in the build menu. */
  private editReef(kind: number): void {
    this.exitSpecialModes({ closePark: true });
    this.setTool("inspect");
    this.hud.hideInspect();
    const waves = this.view.surfWaves;
    waves.sync(this.city);
    const open = waves.sims.filter((sim) => !sim.calm);
    if (open.length === 0) return this.flash("Rund um diese Insel bricht gerade keine Welle.");
    const near = waves.nearest(this.camera.target.x, this.camera.target.z);
    let seen = -1;
    this.reefCard.show({
      beaches: () => open.map((sim) => ({ name: coastName(sim.spot), kind: sim.chosen, natural: sim.natural })),
      show: (beach, wanted) => {
        const sim = open[beach]!;
        waves.tryReef(waves.sims.indexOf(sim), wanted);
        if (wanted === null || seen === beach) return;
        seen = beach;
        // From the beach side, a little above: the whole wave from the take-off to its end
        const { spot } = sim;
        this.camera.returnTo(spot.originX + spot.shoreDirX * 42, spot.originZ + spot.shoreDirZ * 42, 190);
        this.camera.azimuth = Math.atan2(spot.shoreDirX, spot.shoreDirZ);
        this.camera.polar = 1.12;
        this.camera.update(0);
      },
      cost: REEF_COST,
      funds: () => this.city.funds,
      build: (beach, wanted) => {
        const { originX, originZ } = open[beach]!.spot;
        if (!this.applyLocal({ type: "reef", x: originX, z: originZ, kind: wanted }).ok) return false;
        waves.sync(this.city);
        playSfx("place");
        return true;
      },
      surf: (beach) => {
        const { originX, originZ } = open[beach]!.spot;
        this.startSurfing(-1, { x: originX, z: originZ });
      },
      closed: () => undefined,
    }, Math.max(0, near ? open.indexOf(near) : 0), kind);
  }

  /** After news from the server: own draft on top of what the others saved. */
  private followSkatepark(): void {
    this.reefCard.refresh();
    if (!this.skateBuilder.active) {
      for (const cell of new Set([...this.skateDrafts.values()].map((d) => d.cell))) this.drawSkateDrafts(cell);
      return;
    }
    const cell = this.skateBuildCell;
    if (cell === STREET_BUILD) return this.skateBuilder.rebase([...(this.city.progress?.street ?? [])], NO_EXT);
    if (this.city.services[cell] !== ServiceKind.Skatepark) this.skateBuilder.close(false);
    else this.skateBuilder.rebase(skatePieces(this.city, cell), skateExt(this.city, cell));
  }

  private showLiftDraftBar(): void {
    const draft = this.liftPisteDraft;
    if (!draft) return;
    if (!this.cityConfirmBar) {
      this.cityConfirmBar = mountBuildConfirmBar(document.body, {
        id: "city-confirm",
        theme: "city",
        onConfirm: () => this.commitCityConfirm(),
        onCancel: () => this.cancelCityConfirm(),
        onRotate: () => this.rotateCityPreview(),
        onPart: (id) => {
          if (!this.pierDraft) return;
          const choice = PIER_HEIGHTS.find((h) => h.id === id);
          if (!choice) return;
          this.pierHeightC = choice.c;
          this.pierDraft.heightC = choice.c;
          this.pierDraft.plan = planPier(this.city, this.pierDraft.startX, this.pierDraft.startZ, this.pierDraft.endX, this.pierDraft.endZ, this.pierDraft.forcedDir, choice.c);
          this.view.piers.setPreview(this.pierDraft.plan.pieces, this.pierDraft.plan.ok);
          playSfx("click");
          this.renderCityConfirmBar();
        },
      });
    }
    const cost = LIFT_MODELS[draft.model]!.cost;
    this.cityConfirmBar.update({
      ok: this.city.funds >= cost,
      size: "Piste",
      name: "Lift mit Piste",
      confirmLabel: `Bauen · ${cost.toLocaleString("de-DE")} €`,
      line: window.matchMedia("(pointer: coarse)").matches
        ? "Piste formen, dann bauen. ✕ bricht ab."
        : "Piste formen, dann bauen. Rechtsklick oder Esc bricht ab.",
      tone: this.city.funds >= cost ? "good" : "bad",
      canRotate: false,
    });
  }

  /** Show the automatic piste of a lift that is not built yet, so it can be shaped before "Bauen". */
  private openLiftPisteDraft(valley: number, summit: number, model: number): void {
    const route = skiSpanRoute(this.city, valley, summit);
    const points = planRun(this.city, route) ?? legacyRunPoints(this.city, route);
    this.liftPisteDraft = { valley, summit, model };
    this.cityConfirmBar?.hide();
    const { summit: top, valley: low, upYaw } = route;
    this.runBuilder.open(points, {
      draft: false,
      pendingLift: true,
      land: (x, z) => {
        const at = worldToCell(this.city, x, z);
        if (!at) return false;
        const i = cellIndex(this.city, at.x, at.y);
        return !isWater(this.city, i) && !isRoad(this.city, i) && this.city.levels[i] === 0;
      },
      build: () => false,
      remove: null,
      canvas: this.canvas,
      pick: (clientX, clientY) => this.pickWorldPoint(clientX, clientY),
      follow: (pts, i, clientX, clientY) => {
        const spot = this.pickWorldPoint(clientX, clientY);
        if (!spot) return null;
        void pts; void i;
        return spot;
      },
      smooth: (pts) => runIsSmooth(pts),
      screen: (pts) => {
        const count = pts.length / 3;
        const { camera } = this.camera;
        camera.updateMatrixWorld();
        const rect = this.canvas.getBoundingClientRect();
        const onScreen = (x: number, y: number, z: number) => {
          const v = new THREE.Vector3(x, y, z).project(camera);
          return v.z > 1 ? null : { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - v.y * 0.5) * rect.height };
        };
        const knobs = Array.from({ length: count }, (_, i) => onScreen(pts[i * 3]!, sampleLiveTerrainHeight(this.city, pts[i * 3]!, pts[i * 3 + 1]!) + pts[i * 3 + 2]! + 0.6, pts[i * 3 + 1]!));
        const path = runPath(pts);
        const line = Array.from(path.x, (x, k) => {
          const z = path.z[k]!;
          const at = onScreen(x, sampleLiveTerrainHeight(this.city, x, z) + 0.6, z);
          return at && { ...at, after: Math.min(count - 2, Math.floor((k / Math.max(1, path.x.length - 1)) * (count - 1))) };
        });
        const far = camera.position.distanceTo(new THREE.Vector3((top.x + low.x) / 2, (top.y + low.y) / 2, (top.z + low.z) / 2));
        return { knobs, line, metre: this.canvas.clientHeight / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(10, far)) };
      },
      show: (pts, chosen) => this.view.runEdit.show(this.city, pts, chosen, pts, this.camera.camera, this.canvas.clientHeight),
      save: (pts) => pts ?? points,
      hold: (end, x, z) => {
        const at = end === "start" ? top : low;
        const d = Math.hypot(x - at.x, z - at.z);
        const k = d > RUN_LEASH ? RUN_LEASH / d : 1;
        return { x: at.x + (x - at.x) * k, z: at.z + (z - at.z) * k };
      },
      measure: () => runFacts(this.city, route),
      ride: () => undefined,
      close: () => {
        this.liftPisteDraft = null;
        this.cityConfirmBar?.hide();
        if (this.liftPair) this.renderCityConfirmBar();
        else this.view.setSkiLiftPreview(this.city, null, null, true);
      },
      lifts: [],
      at: 0,
      go: () => undefined,
      other: () => -1,
    });
    this.view.setSkiLiftPreview(this.city, valley, summit, true, model, null);
    this.showLiftDraftBar();
    if (this.cityConfirmBar) {
      const low = document.querySelector<HTMLElement>(".run-build[data-pending-lift] .sk-build-low");
      if (low) this.cityConfirmBar.element.style.bottom = Math.max(12, Math.round(window.innerHeight - low.getBoundingClientRect().top + 10)) + "px";
    }
    const corners = Array.from({ length: points.length / 3 }, (_, i) => new THREE.Vector3(points[i * 3]!, sampleLiveTerrainHeight(this.city, points[i * 3]!, points[i * 3 + 1]!), points[i * 3 + 1]!));
    this.camera.azimuth = upYaw + Math.PI;
    const portrait = window.innerWidth < window.innerHeight;
    this.camera.polar = portrait ? 0.42 : 0.65;
    const bar = this.cityConfirmBar?.element.getBoundingClientRect();
    const bottom = bar && bar.height > 0 ? 1 - (2 * (bar.top - 28)) / window.innerHeight : 0.2;
    this.camera.frame(corners, { left: -0.72, right: 0.72, bottom, top: portrait ? 0.76 : 0.8 }, 90, this.camera.polar, true);
  }

  private buildLiftWithDraftPiste(): void {
    const draft = this.liftPisteDraft;
    if (!draft) return;
    const problem = this.skiLiftProblem(draft.valley, draft.summit);
    if (problem) {
      playSfx("reject");
      this.flash(problem);
      return;
    }
    const points = this.runBuilder.current();
    this.liftPisteDraft = null;
    this.runBuilder.close(false);
    this.liftPair = null;
    this.cityPlacement.cancel();
    this.cityConfirmBar?.hide();
    this.view.setSkiLiftPreview(this.city, null, null, true);
    const res = this.applyLocal({ type: "service", index: draft.valley, kind: ServiceKind.SkiLift, summitCell: draft.summit, ...(draft.model > 0 ? { liftModel: draft.model } : {}), ...(this.liftBranch ? { branch: true } : {}) });
    if (res.ok && points.length >= 6) this.applyLocal({ type: "piste", index: draft.valley, points });
    this.liftBranch = null;
    this.cancelStroke(false);
  }

  private readonly pisteFunparkPlaced = new Map<string, number[]>();

  /** Random rails, kickers and boxes along one piste, spaced so they stay rideable. */
  private pisteFunpark(liftCell: number, runIndex: number, action: "roll" | "remove"): void {
    const key = liftCell + ":" + runIndex;
    const previous = this.pisteFunparkPlaced.get(key) ?? [];
    const standing = previous.filter((cell) => isFunparkService(this.city.services[cell] ?? 0));
    if (standing.length > 0) this.applyLocal({ type: "bulldoze", cells: standing });
    this.pisteFunparkPlaced.delete(key);
    if (action === "remove") {
      this.flash(standing.length > 0 ? "Funpark von der Piste entfernt." : "Hier liegt kein gewürfelter Funpark.");
      this.reopenPiste(liftCell, runIndex);
      return;
    }
    const route = liftRuns(this.city, liftCell)[runIndex];
    if (!route) return;
    const kinds = [ServiceKind.FunparkRail, ServiceKind.FunparkKicker, ServiceKind.FunparkBox];
    const placed: number[] = [];
    const length = route.path.length;
    let along = 55 + Math.random() * 25;
    let n = 0;
    while (along < length - 45 && placed.length < 6) {
      const side = (n % 2 === 0 ? -1 : 1) * (2 + Math.random() * 3);
      const spot = pistePoint(route, along, side);
      const cellAt = worldToCell(this.city, spot.x, spot.z);
      along += 48 + Math.random() * 28;
      n += 1;
      if (!cellAt) continue;
      const index = cellIndex(this.city, cellAt.x, cellAt.y);
      const kind = kinds[Math.floor(Math.random() * kinds.length)]!;
      if (!canPlace(this.city, index, "service", { kind })) continue;
      const yaw = funparkYaw(this.city, index);
      const res = this.applyLocal({ type: "service", index, kind, tune: { yaw: Math.round(yaw) } });
      if (res.ok) placed.push(index);
    }
    if (placed.length > 0) this.pisteFunparkPlaced.set(key, placed);
    this.flash(placed.length > 0 ? `${placed.length} Funpark-Teile auf der Piste.` : "Kein freier Platz auf der Piste für Funpark-Teile.");
    this.reopenPiste(liftCell, runIndex);
  }

  private reopenPiste(liftCell: number, runIndex: number): void {
    const route = liftRuns(this.city, liftCell)[runIndex];
    if (!route) return;
    const mid = pistePoint(route, route.path.length * 0.5);
    const at = worldToCell(this.city, mid.x, mid.z);
    if (at) this.showCell(at);
  }

  /** Editor for the run of one lift: points on the slope, seen from the valley. */
  private editLift(cell: number, mode: "" | "station" | "summit" = ""): void {
    const entry = this.city.progress?.skiLifts?.[cell];
    if (!entry) return;
    const route = computeSkiRunRoute(this.city, cell);
    const model = liftModelOf(this.city, cell);
    const vc = cellCoords(this.city, cell);
    const valley = cellToWorld(this.city, vc.x, vc.y);
    const rawAuto = new RopeLine(this.city, route).toNodes();
    const seededAuto: LiftNodeDraft[] = [];
    for (let i = 0; i < rawAuto.length; i += 3) {
      seededAuto.push({ x: rawAuto[i]!, z: rawAuto[i + 1]!, type: rawAuto[i + 2] === 1 ? 1 : 0 });
    }
    const existingNodes: LiftNodeDraft[] | null = entry.nodes && entry.nodes.length >= 3
      ? Array.from({ length: Math.floor(entry.nodes.length / 3) }, (_, k) => ({
          x: entry.nodes![k * 3]!,
          z: entry.nodes![k * 3 + 1]!,
          type: (entry.nodes![k * 3 + 2] === 1 ? 1 : 0) as 0 | 1,
        }))
      : null;
    const toFlat = (nodes: LiftNodeDraft[] | null): number[] | null =>
      nodes && nodes.length > 0 ? nodes.flatMap((n) => [n.x, n.z, n.type]) : null;
    const spot = new THREE.Vector3();
    const onScreen = (wx: number, wz: number): { x: number; y: number } | null => {
      const wy = sampleLiveTerrainHeight(this.city, wx, wz) + 3.2;
      const rect = this.canvas.getBoundingClientRect();
      spot.set(wx, wy, wz).project(this.camera.camera);
      return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
    };
    this.hud.hideInspect();
    let valleyNow = cell;
    this.liftBuilder.open(
      { summitCell: entry.summitCell, valleyCell: cell, nodes: existingNodes },
      seededAuto,
      {
        canvas: this.canvas,
        liftName: entry.name || model.name,
        valleyCell: cell,
        valley,
        cellWorld: (c) => {
          const cc = cellCoords(this.city, c);
          return cellToWorld(this.city, cc.x, cc.y);
        },
        pick: (clientX, clientY) => this.pickWorldPoint(clientX, clientY),
        pickCell: (clientX, clientY) => {
          const w = this.pickWorldPoint(clientX, clientY);
          if (!w) return null;
          const cc = worldToCell(this.city, w.x, w.z);
          return cc ? cellIndex(this.city, cc.x, cc.y) : null;
        },
        screen: (draft: LiftEditDraft) => {
          this.camera.camera.updateMatrixWorld();
          const sw = cellCoords(this.city, draft.summitCell);
          const sWorld = cellToWorld(this.city, sw.x, sw.y);
          const vw = cellCoords(this.city, draft.valleyCell ?? cell);
          const vWorld = cellToWorld(this.city, vw.x, vw.y);
          const list = draft.nodes ?? [];
          return [
            onScreen(vWorld.x, vWorld.z),
            ...list.map((n) => onScreen(n.x, n.z)),
            onScreen(sWorld.x, sWorld.z),
          ];
        },
        preview: (draft, valid) => {
          if (!draft) {
            this.view.setSkiLiftPreview(this.city, null, null, true);
            return;
          }
          valleyNow = draft.valleyCell ?? cell;
          this.view.setSkiLiftPreview(this.city, valleyNow, draft.summitCell, valid, model.id, "summit", toFlat(draft.nodes));
        },
        validate: (draft) => {
          const flat = toFlat(draft.nodes);
          const valleyAt = draft.valleyCell ?? cell;
          const v = validateSkiLiftRoute(this.city, valleyAt, draft.summitCell, flat, cell);
          let reason = v.reason;
          let ok = v.ok;
          if (ok && valleyAt !== cell) {
            const free = isSkiLiftStationFree(this.city, valleyAt) || valleyAt === entry.summitCell;
            if (!free) {
              ok = false;
              reason = "Talstation braucht ein freies Landfeld.";
            }
          }
          const cost = ok ? liftEditCost(this.city, cell, draft.summitCell, flat, valleyAt) : 0;
          return { ok, reason, span: v.span, gain: v.gain, cost };
        },
        save: (draft) => {
          const flat = toFlat(draft.nodes);
          const valleyAt = draft.valleyCell ?? cell;
          const res = this.applyLocal({ type: "liftEdit", index: cell, summitCell: draft.summitCell, nodes: flat, ...(valleyAt !== cell ? { valleyCell: valleyAt } : {}) });
          if (!res.ok) {
            if (res.reason) this.flash(res.reason);
            return false;
          }
          this.flash("Lift aktualisiert.");
          return true;
        },
        close: () => {
          this.view.setSkiLiftPreview(this.city, null, null, true);
          const shown = this.city.services[valleyNow] === ServiceKind.SkiLift ? valleyNow : cell;
          this.showCell(cellCoords(this.city, shown));
        },
        towers: (from, to) => {
          const flat = new RopeLine(this.city, skiSpanRoute(this.city, from, to), model.id).toNodes();
          return Array.from({ length: flat.length / 3 }, (_, k) => ({ x: flat[k * 3]!, z: flat[k * 3 + 1]!, type: 0 as const }));
        },
        branch: (draft, changed, station) => {
          const at = draft.valleyCell ?? cell;
          if (changed) {
            const res = this.applyLocal({ type: "liftEdit", index: cell, summitCell: draft.summitCell, nodes: toFlat(draft.nodes), ...(at !== cell ? { valleyCell: at } : {}) });
            if (!res.ok) {
              if (res.reason) this.flash(res.reason);
              return;
            }
          }
          const mid = liftMids(this.city, at).find((m) => Math.hypot(m.x - station.x, m.z - station.z) < 2);
          this.liftBuilder.close(false);
          if (mid) this.startLiftBranch(mid);
          if (this.liftBranch) this.camera.focusNear(station.x, station.z, 130);
          else this.showCell(cellCoords(this.city, at));
        },
        flash: (msg) => this.flash(msg),
      },
      mode,
    );
    const summitAt = cellCoords(this.city, entry.summitCell);
    const summit = cellToWorld(this.city, summitAt.x, summitAt.y);
    const shown = existingNodes ?? seededAuto;
    const corners = [
      new THREE.Vector3(valley.x, sampleLiveTerrainHeight(this.city, valley.x, valley.z) + 3.2, valley.z),
      ...shown.map((n) => new THREE.Vector3(n.x, sampleLiveTerrainHeight(this.city, n.x, n.z) + 3.2, n.z)),
      new THREE.Vector3(summit.x, sampleLiveTerrainHeight(this.city, summit.x, summit.z) + 3.2, summit.z),
    ];
    const lowBar = document.querySelector<HTMLElement>(".sk-build-low");
    const low = lowBar?.getBoundingClientRect();
    this.camera.azimuth = route.upYaw + Math.PI;
    this.camera.polar = 0.75;
    if (low) this.camera.frame(corners, { left: -0.85, right: 0.85, bottom: 1.08 - (low.top / window.innerHeight) * 2, top: 0.62 }, 90, 0.75);
  }

  private shapeRun(cell: number, run = 0): void {
    const span = (): { run?: number[]; more?: number[][] } | undefined => this.city.services[cell] === ServiceKind.SkiLift ? this.city.progress?.skiLifts?.[cell] : undefined;
    const laid = (): RunPoints | null => (run > 0 ? span()?.more?.[run - 1] : span()?.run) ?? null;
    // One more than there are: the player draws a new one
    const draft = run > 0 && run === (span()?.more?.length ?? 0) + 1;
    if (!span()?.run || (!draft && !laid()) || (draft && run > MORE_RUNS)) return;
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    const route = (): SkiRunRoute => liftRuns(this.city, cell)[draft ? 0 : run] ?? computeSkiRunRoute(this.city, cell, true);
    const all = cellsWith(this.city.services, ServiceKind.SkiLift).filter((at) => this.city.progress?.skiLifts?.[at]?.run).flatMap((at) => liftRuns(this.city, at));
    const { summit, valley, upYaw } = route();
    // A new run leaves both stations on the side the first one does not use
    const begin = (): RunPoints => {
      const first = route().path;
      const across = (x: number, z: number, at: { x: number; z: number }): number => (x - at.x) * Math.cos(upYaw) - (z - at.z) * Math.sin(upYaw);
      const top = across(first.x[first.x.length - 1]!, first.z[first.z.length - 1]!, summit) > 0 ? -18 : 18;
      const low = across(first.x[0]!, first.z[0]!, valley) > 0 ? -18 : 18;
      return [summit.x + Math.cos(upYaw) * top, summit.z - Math.sin(upYaw) * top, 0, valley.x + Math.cos(upYaw) * low, valley.z - Math.sin(upYaw) * low, 0];
    };
    const open = laid() ?? begin();
    const spot = new THREE.Vector3();
    const onScreen = (at: THREE.Vector3): { x: number; y: number } | null => {
      const rect = this.canvas.getBoundingClientRect();
      spot.copy(at).project(this.camera.camera);
      return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
    };
    this.runBuilder.open(open, {
      draft,
      land: (x, z) => {
        const at = worldToCell(this.city, x, z);
        if (!at) return false;
        const i = cellIndex(this.city, at.x, at.y);
        return !isWater(this.city, i) && !isRoad(this.city, i) && this.city.levels[i] === 0;
      },
      build: (points) => {
        if (!this.applyLocal({ type: "piste", index: cell, points, run }).ok) return false;
        this.shapeRun(cell, run);
        this.flash("Neue Piste liegt. Punkte ziehen, Schnee aufschütten oder gleich Probe fahren.");
        return true;
      },
      remove: run > 0 && !draft ? () => {
        this.applyLocal({ type: "piste", index: cell, points: null, run });
        this.showCell(cellCoords(this.city, cell));
      } : null,
      canvas: this.canvas,
      pick: (clientX, clientY) => this.pickWorldPoint(clientX, clientY),
      follow: (points, i, clientX, clientY) => {
        const { camera } = this.camera;
        camera.updateMatrixWorld();
        const rect = this.canvas.getBoundingClientRect();
        const ray = new THREE.Vector3(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        if (ray.y > -0.04) return null;
        let next = [...points];
        const off = (at: RunPoints): number => {
          const seen = onScreen(knobAt(this.city, at, i, laid()));
          return seen ? Math.hypot(seen.x - clientX, seen.y - clientY) : Infinity;
        };
        let miss = off(next);
        // Level with the point, then again at its new height: it stays on its own slope
        for (let k = 0; k < 8 && miss > 0.5; k += 1) {
          const far = (knobAt(this.city, next, i, laid()).y - camera.position.y) / ray.y;
          const dx = camera.position.x + ray.x * far - next[i * 3]!;
          const dz = camera.position.z + ray.z * far - next[i * 3 + 1]!;
          const part = Math.min(0.7, 12 / Math.max(1, Math.hypot(dx, dz)));
          const tried = [...next];
          tried[i * 3] = next[i * 3]! + dx * part;
          tried[i * 3 + 1] = next[i * 3 + 1]! + dz * part;
          const left = off(tried);
          if (left >= miss) break;
          [next, miss] = [tried, left];
        }
        return { x: next[i * 3]!, z: next[i * 3 + 1]! };
      },
      smooth: (points) => runIsSmooth(points),
      screen: (points) => {
        const count = points.length / 3;
        const { camera } = this.camera;
        camera.updateMatrixWorld();
        const knobs = Array.from({ length: count }, (_, i) => onScreen(knobAt(this.city, points, i, laid())));
        // Every place of the line knows the point it follows, seen from the summit
        const path = runPath(points);
        const drawn = { ...route(), path };
        const marks = Array.from({ length: count }, (_, i) => pisteNear(drawn, points[i * 3]!, points[i * 3 + 1]!).along);
        const line = Array.from(path.x, (x, k) => {
          const z = path.z[k]!;
          let after = 0;
          while (after < count - 2 && marks[after + 1]! >= k * RUN_STEP) after += 1;
          const at = onScreen(new THREE.Vector3(x, sampleLiveTerrainHeight(this.city, x, z) + 0.6, z));
          return at && { ...at, after };
        });
        const far = camera.position.distanceTo(new THREE.Vector3((summit.x + valley.x) / 2, (summit.y + valley.y) / 2, (summit.z + valley.z) / 2));
        return { knobs, line, metre: this.canvas.clientHeight / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(10, far)) };
      },
      show: (points, chosen) => withStillTerrain(this.city, () => this.view.runEdit.show(this.city, points, chosen, laid(), this.camera.camera, this.canvas.clientHeight)),
      save: (points) => (this.applyLocal({ type: "piste", index: cell, points, ...(run ? { run } : {}) }).ok ? laid() : null),
      hold: (end, x, z) => {
        const at = end === "start" ? summit : valley;
        const d = Math.hypot(x - at.x, z - at.z);
        const k = d > RUN_LEASH ? RUN_LEASH / d : 1;
        return { x: at.x + (x - at.x) * k, z: at.z + (z - at.z) * k };
      },
      measure: () => runFacts(this.city, route()),
      ride: () => this.startSnowboarding(cell, false, undefined, run),
      close: () => this.showCell(cellCoords(this.city, cell)),
      lifts: all.map((at) => ({ name: liftLabel(this.city, at.liftCell) + (all.some((other) => other.liftCell === at.liftCell && other.run) ? ` · Piste ${(at.run ?? 0) + 1}` : "") })),
      at: all.findIndex((at) => at.liftCell === cell && (at.run ?? 0) === run),
      go: (next) => this.shapeRun(all[next]!.liftCell, all[next]!.run ?? 0),
      other: (x, z) => all.findIndex((at) => (at.liftCell !== cell || (at.run ?? 0) !== run) && pisteNear(at, x, z).dist < 9),
    });
    // Drawing needs to see the whole slope: the first run belongs in the picture as well
    const points = draft ? this.city.progress!.skiLifts![cell]!.run! : open;
    const corners = Array.from({ length: points.length / 3 }, (_, i) => knobAt(this.city, points, i, points));
    const low = document.querySelector<HTMLElement>(".sk-build-low")!.getBoundingClientRect();
    // Looking up the slope from the valley, high enough to see hollows
    this.camera.azimuth = upYaw + Math.PI;
    this.camera.polar = 0.75;
    this.camera.frame(corners, { left: -0.85, right: 0.85, bottom: 1.08 - (low.top / window.innerHeight) * 2, top: 0.62 }, 90, 0.75);
  }

  private showSkatepark(cell: number): void {
    const pieces = skatePieces(this.city, cell);
    const count = (...kinds: SkateKind[]): number => pieces.filter((p) => kinds.includes(p.k)).length;
    this.hud.showInspect({
      kind: "field",
      kicker: `Freizeit · ${skateArea(skateExt(this.city, cell))} Felder`,
      title: "Skatepark",
      stats: [
        { icon: "home", label: "Rampen", value: String(count("quarter", "vert", "mini_s", "mini_m", "mini_l", "spine", "bowl", "kicker", "funbox", "pyramid")) },
        { icon: "work", label: "Rails und Kanten", value: String(count("rail", "slant", "rainbow", "ledge", "bench", "stairs", "pad")) },
        { icon: "box", label: "Wert", value: `${skateValue(pieces).toLocaleString("de-DE")} €` },
      ],
      families: [],
      hires: [],
      skatepark: { cell },
      note: serviceInfo(ServiceKind.Skatepark)?.blurb ?? null,
      budget: null,
      gift: null,
      canRotate: false,
    });
  }

  /** 0.205: Spawn & drive the 3D Kettenbagger (excavator) in City Walk mode with live digging & dumping. */
  startCityExcavator(): void {
    const startX = this.walk.active ? this.walk.x : this.camera.target.x;
    const startZ = this.walk.active ? this.walk.z : this.camera.target.z;
    const exYaw = this.walk.active ? (this.walk.yaw + Math.PI) : 0;
    if (this.walk.active) this.walk.exit();
    this.view.setTerrainBrush(null);
    if (this.tfBar) this.tfBar.hidden = true;
    this.view.setWalking(true);
    const halfW = (this.city.width * CELL_SIZE) * 0.5 - 4;
    const halfH = (this.city.height * CELL_SIZE) * 0.5 - 4;
    let lastSafeX = startX;
    let lastSafeZ = startZ;
    this.excavatorRide.start(
      {
        scene: this.view.getScene(),
        camera: this.camera.camera,
        canvas: this.canvas,
        groundAt: (x, z, heading) => {
          const y0 = streetY(this.city, x, z);
          const fx = Math.sin(heading);
          const fz = Math.cos(heading);
          const rx = Math.cos(heading);
          const rz = -Math.sin(heading);
          const yFwd = streetY(this.city, x + fx * 1.5, z + fz * 1.5);
          const yRight = streetY(this.city, x + rx * 1.1, z + rz * 1.1);
          return {
            y: y0,
            slopePitch: Math.atan2(yFwd - y0, 1.5),
            slopeRoll: Math.atan2(y0 - yRight, 1.1),
          };
        },
        clampPos: (nx, nz) => {
          const cx = Math.max(-halfW, Math.min(halfW, nx));
          const cz = Math.max(-halfH, Math.min(halfH, nz));
          const cell = worldToCell(this.city, cx, cz);
          if (cell && isWater(this.city, cellIndex(this.city, cell.x, cell.y)) && !isRoad(this.city, cellIndex(this.city, cell.x, cell.y))) {
            return { x: lastSafeX, z: lastSafeZ };
          }
          lastSafeX = cx;
          lastSafeZ = cz;
          return { x: cx, z: cz };
        },
        digAt: (wx, wz) => {
          const res = this.applyTerraformAt(wx, wz, "lower", 1.15, 1.5);
          return res.ok ? 1.0 : 0;
        },
        dumpAt: (wx, wz) => {
          const res = this.applyTerraformAt(wx, wz, "raise", 1.15, 1.5);
          return res.ok;
        },
        onExit: (ex, ez, exitYaw) => {
          this.commitWalkStart(ex, ez, exitYaw);
        },
      },
      startX,
      startZ,
      exYaw,
      "3p",
    );
  }

  private terraformModeOf(tool: ToolId): TerrainBrushMode | null {
    if (tool === "tf_raise") return "raise";
    if (tool === "tf_lower") return "lower";
    if (tool === "tf_flatten") return "flatten";
    if (tool === "tf_waterpit") return "waterpit";
    if (tool === "tf_paint") return "paint";
    if (tool === "tf_peak") return "peak";
    if (tool === "tf_ridge") return "ridge";
    if (tool === "tf_terrace") return "terrace";
    if (tool === "tf_smooth") return "smooth";
    if (tool === "tf_clear") return "clear";
    if (tool === "tf_grow") return "grow";
    return null;
  }

  private terraformRadius(): number {
    if (this.tfBrushSize === "small") return 1.15;
    if (this.tfBrushSize === "large") return 3.5;
    if (this.tfBrushSize === "mountain") return 11;
    if (this.tfBrushSize === "giant") return 17;
    return 2.2;
  }

  private initTerraformBar(): void {
    const bar = document.createElement("div");
    bar.id = "tf-brush-bar";
    bar.hidden = true;
    const chips = (kind: string, list: readonly (readonly [string | number, string])[]): string => list.map(([id, label]) => `<button type="button" class="tf-chip" data-tf-${kind}="${id}">${label}</button>`).join("");
    bar.innerHTML = `
      <button type="button" class="tf-pick" aria-haspopup="menu"><img alt="" width="34" height="34" draggable="false"><b></b></button>
      <div class="tf-group" role="group" aria-label="Pinselgröße">${chips("size", BRUSH_SIZES)}</div>
      <div class="tf-group tf-mat-group" role="group" aria-label="Bodenschicht" hidden>${chips("mat", SOILS)}</div>
    `;
    bar.addEventListener("click", (ev) => {
      const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("button");
      if (!btn) return;
      if (btn.classList.contains("tf-pick")) {
        const r = btn.getBoundingClientRect();
        return this.openLandWheel(r.left + r.width / 2, r.top);
      }
      if (btn.dataset.tfSize) this.tfBrushSize = btn.dataset.tfSize as TerrainBrushSize;
      if (btn.dataset.tfMat) this.tfMaterial = Number(btn.dataset.tfMat) as TerrainMaterialId;
      this.paintTerraformBar();
    });
    document.body.append(bar);
    this.tfBar = bar;
    this.paintTerraformBar();
    window.addEventListener("resize", () => this.positionTerraformBar());
    // The build menu folds away in its own time, the bar follows it
    const follow = new ResizeObserver(() => this.positionTerraformBar());
    for (const id of ["#rail", "#dock", "#city-confirm"]) {
      const el = document.querySelector(id);
      if (el) follow.observe(el);
    }
  }

  private paintTerraformBar(): void {
    const bar = this.tfBar;
    if (!bar) return;
    const own = LAND_TOOLS.find((item) => item.tool === this.tool) ?? LAND_TOOLS[0]!;
    const pick = bar.querySelector<HTMLElement>(".tf-pick")!;
    pick.querySelector("img")!.src = `${BASE_URL}karten/${own.tool}.webp`;
    pick.querySelector("b")!.textContent = own.label;
    pick.setAttribute("aria-label", `Werkzeug: ${own.label}, wechseln`);
    bar.querySelector<HTMLElement>(".tf-mat-group")!.hidden = this.tool !== "tf_paint";
    for (const el of bar.querySelectorAll<HTMLButtonElement>(".tf-chip")) el.setAttribute("aria-pressed", String(el.dataset.tfSize === this.tfBrushSize || el.dataset.tfMat === String(this.tfMaterial)));
  }

  /** All terrain work in one wheel: right click, or the button beside the brush sizes. */
  private openLandWheel(x: number, y: number): void {
    this.wheel.show(x, y, { title: "Landschaft", note: BRUSH_NAMES[this.terraformModeOf(this.tool) ?? "raise"], items: this.landTools() });
  }

  /** The fields of that wheel, also behind "Landschaft" in the wheel of the map. */
  private landTools(): WheelItem[] {
    const brush = (tool: ToolId): WheelItem => {
      const item = LAND_TOOLS.find((entry) => entry.tool === tool)!;
      return { id: tool, label: item.label, image: tool, note: item.name === item.label ? undefined : item.name, onPick: () => this.setTool(tool) };
    };
    const group = (id: string, label: string, image: string, tools: readonly ToolId[]): WheelItem => {
      const items = tools.map(brush);
      return { id, label, image, note: items.map((item) => item.label).join(", "), items };
    };
    return [
      group("up", "Hoch", "tf_raise", ["tf_raise", "tf_peak", "tf_ridge"]),
      group("flat", "Glatt", "tf_smooth", ["tf_smooth", "tf_flatten", "tf_terrace"]),
      { ...brush("tf_clear"), note: "Bäume, Steine, Gestrüpp weg" },
      { ...brush("tf_grow"), note: "Wieder wachsen lassen" },
      { id: "soil", label: "Boden", image: "tf_paint", note: SOILS.map(([, label]) => label).join(", "), items: SOILS.map(([mat, label]) => ({ id: `mat${mat}`, label, image: `tf_mat_${mat}`, onPick: () => { this.tfMaterial = mat; this.setTool("tf_paint"); } })) },
      { id: "size", label: "Größe", image: "tf_size_large", note: BRUSH_SIZES.find(([id]) => id === this.tfBrushSize)![1], items: BRUSH_SIZES.map(([size, label]) => ({ id: size, label, image: `tf_size_${size}`, onPick: () => { this.tfBrushSize = size; if (!this.terraformModeOf(this.tool)) this.setTool("tf_raise"); this.paintTerraformBar(); } })) },
      group("down", "Runter", "tf_lower", ["tf_lower", "tf_waterpit"]),
    ];
  }

  /** 0.208: Place #tf-brush-bar cleanly above #city-build-banner, #city-confirm, #rail, and #dock with zero overlap. */
  private positionTerraformBar(): void {
    const bar = this.tfBar;
    if (!bar || bar.hidden) return;
    let minTop = window.innerHeight - 92;
    const selectors = ["#city-build-banner", "#city-confirm", "#rail", "#dock"];
    for (const sel of selectors) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el || el.hidden || getComputedStyle(el).display === "none") continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.top > window.innerHeight * 0.25 && r.top < minTop) {
        minTop = r.top;
      }
    }
    const bottomPx = Math.max(108, Math.round(window.innerHeight - minTop + 12));
    bar.style.bottom = bottomPx + "px";
  }

  private pickWorldPoint(clientX: number, clientY: number, water = false): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera.camera);
    const ray = this.raycaster.ray;
    const hit = pickCityTerrainRay(
      this.city,
      { x: ray.origin.x, y: ray.origin.y, z: ray.origin.z },
      { x: ray.direction.x, y: ray.direction.y, z: ray.direction.z },
    );
    if (hit) return { x: hit.point.x, z: hit.point.z };
    if (water) {
      const sea = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SURF_WATER_Y);
      const wet = ray.intersectPlane(sea, this.hit);
      if (wet) return { x: wet.x, z: wet.z };
    }
    const pt = ray.intersectPlane(this.ground, this.hit);
    return pt ? { x: pt.x, z: pt.z } : null;
  }

  /** The brush under the moving finger: only its ring and its stroke, no look at single fields. */
  private brushTo(clientX: number, clientY: number, mode: TerrainBrushMode): void {
    const pt = this.pickWorldPoint(clientX, clientY);
    if (!pt) {
      this.view.setTerrainBrush(null);
      return;
    }
    this.view.setTerrainBrush(this.city, pt.x, pt.z, this.terraformRadius(), mode);
    if (performance.now() - this.tfLastAt < 45) return;
    this.applyTerraformAt(pt.x, pt.z, mode);
    // Zeit ab Ende messen, damit auf langsamen Geräten zwischendurch gezeichnet wird.
    this.tfLastAt = performance.now();
  }

  private applyTerraformAt(
    wx: number,
    wz: number,
    mode: TerrainBrushMode,
    radius = this.terraformRadius(),
    strength = 1.0,
    material: TerrainMaterialId = this.tfMaterial,
  ): ReturnType<typeof applyCommand> {
    const { tx, tz } = worldToTileFloat(this.city, wx, wz);
    if (mode === "clear") this.view.clearPlants(cellsUnderBrush(this.city, tx, tz, radius));
    return this.applyLocal(
      {
        type: "terraform",
        tx,
        tz,
        radius,
        mode,
        strength,
        ...((mode === "flatten" || mode === "ridge") && this.tfFlattenY !== undefined ? { targetY: this.tfFlattenY } : {}),
        ...(mode === "paint" ? { material } : {}),
      },
      true,
    );
  }

  private heldState: (() => void) | null = null;
  private heldTimer = 0;
  private heldSince = 0;
  private holdState(show: () => void): void {
    if (!this.heldState || this.tfDragging) this.heldSince = performance.now();
    this.heldState = show;
    window.clearTimeout(this.heldTimer);
    // Others may keep building: never wait longer than a moment after the own stroke
    const rest = Math.max(0, Math.min(350, this.heldSince + 1200 - performance.now()));
    this.heldTimer = window.setTimeout(() => {
      if (this.tfDragging) {
        this.holdState(show);
        return;
      }
      this.heldState = null;
      show();
    }, rest);
  }

  private commitWalkStart(x: number, z: number, yaw: number): boolean {
    if (this.walk.active) return false;
    this.clearWalkHold();
    this.wheel.hide();
    this.walkStart.hide();
    // Keep the current build tool (or Lupe) so Zu Fuß can place/select immediately.
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.walk.enter(x, z, yaw);
    // A free view first: the build menu opens by itself only with a building already in hand.
    this.hud.setMenuOpen(this.tool !== "inspect");
    document.querySelector("#toggle-walk")?.setAttribute("aria-pressed", "true");
    return true;
  }

  private walkKey(event: KeyboardEvent): boolean {
    if (!this.walk.active || event.repeat || this.wheel.open || (event.code !== "KeyF" && event.code !== "KeyK")) return false;
    // F also belongs to the own pickup, right beside it
    if (event.code === "KeyF" && (this.parked.press(event.code) || this.boatVisit.press(event.code))) return true;
    event.preventDefault();
    if (event.code === "KeyF") this.callVehicle();
    else this.startSkating(this.walk.x, this.walk.z, this.walk.yaw + Math.PI);
    return true;
  }

  private callVehicle(): void {
    this.walk.releaseLock();
    this.wheel.show(window.innerWidth / 2, window.innerHeight / 2, {
      title: "Fahrzeuge",
      items: [...this.garage({ x: this.walk.x, z: this.walk.z, yaw: this.walk.yaw }), { id: "digger", label: "Bagger", image: "digger", note: "Gelände formen", onPick: () => this.startCityExcavator() }],
      onClose: () => window.setTimeout(() => { if (!this.wheel.open) this.walk.relock(); }, 60),
    });
    // A lock asked for just before may still arrive
    window.setTimeout(() => { if (this.wheel.open) this.walk.releaseLock(); }, 250);
  }

  /** Escape while walking: close inspect/overlays first, then leave walk. */
  private walkEscape(): boolean {
    if (this.wheel.open) {
      this.wheel.hide();
      return true;
    }
    if (this.miniMap.opened) {
      this.miniMap.open();
      return true;
    }
    if (this.cityFb.isOpen) {
      this.cityFb.toggle(false);
        this.familyDir.toggle(false);
      return true;
    }
    if (this.orders.isOpen()) {
      this.orders.toggle(false);
      return true;
    }
    if (document.body.dataset.zoo === "on") {
      this.zooView.hide();
      return true;
    }
    if (this.parkView.gateOpen) {
      this.parkView.hideGate();
      return true;
    }
    if (this.wildlifeCard.isOpen) {
      this.wildlifeCard.hide();
      this.view.setSelectedWildAnimal(null);
      return true;
    }
    if (this.hud.closeOverlays()) return true;
    if (this.focus) {
      this.focus = null;
      this.hud.hideInspect();
      return true;
    }
    return false;
  }

  /** On foot at the ski resort: the nearest lift, hut or rental within a few steps gets its own button. */
  private lookForOffer(dt: number): void {
    this.offerWait -= dt;
    if (this.offerWait > 0) return;
    this.offerWait = 0.25;
    const { x, z } = this.walk;
    const here = worldToCell(this.city, x, z);
    let best = -1;
    let bestD = CELL_SIZE * 1.5;
    let top = false;
    let midHere: { x: number; z: number } | undefined;
    if (here && !this.city.progress?.off) {
      for (let cy = here.y - 2; cy <= here.y + 2; cy += 1) {
        for (let cx = here.x - 2; cx <= here.x + 2; cx += 1) {
          if (!inBounds(this.city, cx, cy)) continue;
          const index = cellIndex(this.city, cx, cy);
          const summit = liftOfSummit(this.city, index);
          const mid = summit < 0 ? liftOfMidStation(this.city, index) : -1;
          if (summit < 0 && mid < 0 && !isSkiEntryService(this.city.services[index] ?? 0)) continue;
          const at = cellToWorld(this.city, cx, cy);
          const d = Math.hypot(at.x - x, at.z - z);
          if (d >= bestD) continue;
          bestD = d;
          best = summit >= 0 ? summit : mid >= 0 ? mid : index;
          top = summit >= 0;
          midHere = mid >= 0 ? { x: at.x, z: at.z } : undefined;
        }
      }
    }
    // On a wave-beach pier: ride the Santa Monica Ferris wheel or jump into the water to surf!
    if (pierDeckY(this.city, x, z) !== null) {
      for (const wheel of pierWheels(this.city)) {
        if (Math.hypot(wheel.x - x, wheel.z - z) < 9.5) {
          this.offer = { cell: -1, act: "ferris", wheel };
          this.walk.offer("Riesenrad fahren");
          return;
        }
      }
      const fx = -Math.sin(this.walk.yaw);
      const fz = -Math.cos(this.walk.yaw);
      const splashX = x + fx * 3.4;
      const splashZ = z + fz * 3.4;
      if (pierDeckY(this.city, splashX, splashZ) === null) {
        const sc = worldToCell(this.city, splashX, splashZ);
        if (sc && isWater(this.city, cellIndex(this.city, sc.x, sc.y)) && nearWaveBeach(this.city, splashX, splashZ)) {
          this.offer = { cell: -1, act: "pier_jump", splash: { x: splashX, z: splashZ } };
          this.walk.offer("Ins Wasser springen & Surfen");
          return;
        }
      }
    }
    // Right at the door of a home
    for (const home of this.city.progress?.homes ?? []) {
      if (!here || !homeStands(this.city, home)) continue;
      const at = cellCoords(this.city, home.cell);
      const spot = cellToWorld(this.city, at.x, at.y);
      if (Math.hypot(spot.x - x, spot.z - z) >= Math.min(bestD, CELL_SIZE * 1.15)) continue;
      this.offer = { cell: home.cell, act: "home" };
      this.walk.offer(home.owner === this.profileId ? "Hineingehen" : this.hostIn(home) ? `Bei ${home.name} klingeln` : `${home.name} besuchen`);
      return;
    }
    const kind = best >= 0 ? this.city.services[best] : ServiceKind.None;
    this.offer = best < 0 ? null : { cell: best, act: top ? "down" : kind === ServiceKind.SkiLift ? "up" : "open", ...(midHere ? { mid: midHere } : {}) };
    const wall = this.offer ? null : this.graffiti.offer({ x, z, y: this.walk.y - WALK_EYE, yaw: this.walk.yaw });
    if (wall) {
      this.offer = { cell: -1, act: "wall" };
      this.walk.offer(wall, "spray");
      return;
    }
    if ((!this.offer || this.offer.act === "wall") && this.profileId && !this.talkCard.open) {
      const near = this.view.personNear(x, z, this.walk.yaw, 4.2);
      // In front of a wall only whoever is looked at
      const ahead = near ? (-Math.sin(this.walk.yaw) * (near.x - x) - Math.cos(this.walk.yaw) * (near.z - z)) / (Math.hypot(near.x - x, near.z - z) || 1) : 0;
      if (near && (!this.offer || ahead > 0.9)) {
        this.person = { id: near.id, name: near.name, note: near.note, look: avatarOfLook(near.look, near.id) };
        this.offer = { cell: -1, act: "talk" };
        this.walk.offer(`Mit ${near.name.split(" ")[0]} reden`);
        return;
      }
    }
    this.walk.offer(!this.offer ? null
      : top ? (myKit().kind === "board" ? "Mit dem Snowboard abfahren" : "Mit Ski abfahren")
        : kind === ServiceKind.SkiLift ? (midHere || liftJoint(this.city, best) ? `Hoch mit: ${liftLabel(this.city, best)}` : "Mit dem Lift hochfahren")
          : kind === ServiceKind.SkiLodge ? "In die Skibar" : "Zum Verleih");
  }

  private readonly finds = new SeasonFinds();
  private findsAt = 0;
  private toldSeason = "";
  /** Hidden things of the season: on foot and from every vehicle. */
  // ------------------------------------------------------------ hunting (Jagen Phase 1)

  private toggleHunting(): void {
    if (!this.walk.active) return;
    this.setHunting(!this.huntActive);
  }

  private syncHuntWalkState(): void {
    const scope = HUNTING_SCOPE_BY_ID[this.huntingStore.getScopeId()];
    this.walk.setHuntingState({
      active: this.huntActive,
      scoped: this.huntScoped,
      sneaking: this.huntSneaking,
      scopeSens: scope.lookSens,
    });
  }

  private setHunting(on: boolean): void {
    this.huntActive = on;
    if (!on) {
      this.huntScoped = false;
      this.huntSneaking = false;
      this.huntStandDeck = null;
      this.huntingSim.setDogActive(false);
      this.huntingUi.hide();
      sportGoals.end();
    } else {
      this.huntingUi.show();
      sportGoals.begin("hunt", () => undefined);
    }
    this.syncHuntWalkState();
  }

  private toggleHuntScope(): void {
    if (!this.walk.active || !this.huntActive) return;
    this.huntScoped = !this.huntScoped;
    playSfx("click");
    this.syncHuntWalkState();
  }

  private toggleHuntSneak(): void {
    if (!this.walk.active || !this.huntActive) return;
    this.huntSneaking = !this.huntSneaking;
    playSfx("click");
    this.syncHuntWalkState();
  }

  private buyHuntGear(id: HuntingGearId): { ok: boolean; reason?: string } {
    const def = HUNTING_GEAR_BY_ID[id];
    if (!def) return { ok: false, reason: "Unbekannter Gegenstand." };
    if (this.huntingStore.ownsGear(id)) {
      this.equipHuntGear(id);
      return { ok: true };
    }
    if (!wallet.spend(def.price)) {
      return { ok: false, reason: "Nicht genug Taler (" + def.price + " benötigt)." };
    }
    this.huntingStore.unlockGear(id);
    this.equipHuntGear(id, false);
    this.applyLocal({ type: "hunting", op: "buy", gear: id });
    playSfx("cash");
    return { ok: true };
  }

  private equipHuntGear(id: HuntingGearId, persist = true): boolean {
    const def = HUNTING_GEAR_BY_ID[id];
    if (!def || !this.huntingStore.ownsGear(id)) return false;
    let ok = false;
    if (def.category === "weapon") ok = this.huntingStore.setWeaponId(def.id);
    else if (def.category === "scope") ok = this.huntingStore.setScopeId(def.id);
    else if (def.category === "lure") ok = this.huntingStore.setLureId(def.id);
    else if (def.category === "camo") ok = this.huntingStore.setCamoId(def.id);
    if (ok) {
      if (persist) this.applyLocal({ type: "hunting", op: "equip", gear: id });
      playSfx("click");
      this.syncHuntWalkState();
    }
    return ok;
  }

  private cycleHuntWeapon(): void {
    const owned = HUNTING_WEAPONS.filter((w) => this.huntingStore.ownsGear(w.id));
    if (owned.length <= 1) {
      this.huntingUi.openShop("weapons");
      return;
    }
    const cur = this.huntingStore.getWeaponId();
    const idx = owned.findIndex((w) => w.id === cur);
    const next = owned[(idx + 1) % owned.length]!;
    this.equipHuntGear(next.id);
    this.huntingUi.showAlert("Waffe: " + next.name, 1600);
  }

  private selectHuntWeaponSlot(slot: number): void {
    const def = HUNTING_WEAPONS[slot];
    if (!def) return;
    if (!this.huntingStore.ownsGear(def.id)) {
      this.huntingUi.showAlert(def.name + " erst im Jagdladen kaufen.", 2000);
      return;
    }
    this.equipHuntGear(def.id);
    this.huntingUi.showAlert("Waffe: " + def.name, 1500);
  }

  private toggleHuntDog(force?: boolean): void {
    if (!this.walk.active || !this.huntActive) return;
    const next = force === undefined ? !this.huntingSim.dog.active : force;
    this.huntingSim.setDogActive(next, this.walk.x, this.walk.z, this.city);
    playSfx("click");
    this.huntingUi.showAlert(next ? "Jagdhund gerufen — spürt Wild in der Nähe auf!" : "Jagdhund zurückgerufen.", 2200);
  }

  private toggleHuntStand(): boolean {
    if (!this.walk.active) return false;
    if (this.huntStandDeck) {
      const s = this.huntStandDeck;
      this.huntStandDeck = null;
      this.walk.x = s.x;
      this.walk.z = s.z + 2.4;
      this.walk.y = streetY(this.city, this.walk.x, this.walk.z) + WALK_EYE;
      playSfx("click");
      if (this.huntActive) this.huntingUi.showAlert("Vom Hochsitz abgestiegen.", 1600);
      return true;
    }
    const near = findNearbyHuntingStand(this.city, this.walk.x, this.walk.z);
    if (!near) return false;
    this.huntStandDeck = near;
    this.walk.x = near.x;
    this.walk.z = near.z;
    this.walk.y = near.deckY + WALK_EYE;
    playSfx("click");
    if (this.huntActive) this.huntingUi.showAlert("Auf dem Hochsitz! Bessere Sicht & −55 % Witterung (E: Absteigen).", 2600);
    return true;
  }

  private useHuntLure(): void {
    if (!this.walk.active || !this.huntActive) return;
    const lure = HUNTING_LURE_BY_ID[this.huntingStore.getLureId()];
    if (lure.id === "lure_none") {
      this.huntingUi.showAlert("Kein Lockmittel ausgerüstet (Jagdladen).", 2200);
      return;
    }
    const res = this.huntingSim.activateLure(this.walk.x, this.walk.z, lure);
    if (!res.ok) {
      if (res.cooldownLeft > 0) {
        this.huntingUi.showAlert("Lockmittel bereit in " + res.cooldownLeft + " s.", 1800);
      }
      return;
    }
    if (this.mode === "multi") {
      this.socket?.emit("hunt", { op: "lure", x: this.walk.x, z: this.walk.z, radius: lure.radius });
    }
    playSfx("click");
    const msg =
      res.attracted > 0
        ? lure.name + " aktiv! " + res.attracted + " " + (res.attracted === 1 ? "Tier kommt" : "Tiere kommen") + " näher."
        : lure.name + " aktiv — warte ruhig im Wald.";
    this.huntingUi.showAlert(msg, 2400);
  }

  private fireHuntingShot(): { hit: boolean; kind?: HuntingAnimalKind; coins?: number; bonusCoins?: number } {
    if (!this.walk.active || !this.huntActive) return { hit: false };
    if (this.huntShotCooldown > 0) return { hit: false };
    const weapon = HUNTING_WEAPON_BY_ID[this.huntingStore.getWeaponId()];
    this.huntShotCooldown = weapon.cooldownSec;
    this.huntShotJustFired = true;
    const bow = weapon.id === "bow";
    if (!bow) this.huntingUi.pulseFlash();
    playSfx(bow ? "harpoon" : weapon.id === "shotgun" ? "gunshotWide" : "gunshot");

    const cam = this.camera.camera;
    const origin = cam.position;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const res = this.huntingSim.fireShot(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, weapon, this.huntSneaking);
    this.showShot(origin, dir, res.hit ? res.animal : null, weapon.maxRange, bow);
    if (!res.hit) {
      if (this.mode === "multi" && weapon.noiseRadius >= 20) {
        this.socket?.emit("hunt", { op: "spook", x: origin.x, z: origin.z, radius: weapon.noiseRadius });
      }
      return { hit: false };
    }

    playSfx("land");
    const spec = HUNTING_SPECIES_BY_KIND[res.animal.kind];
    const { isNewSpecies, isNewRecord } = this.huntingStore.recordCatch(res.animal.kind, res.weightKg, res.sizeCm, res.points);
    this.applyLocal({
      type: "hunting",
      op: "catch",
      kind: res.animal.kind,
      kg: res.weightKg,
      cm: res.sizeCm,
      points: res.points,
      stock: this.huntingStore.getStock(),
    });
    if (this.mode === "multi") {
      this.socket?.emit("hunt", { op: "kill", kind: res.animal.kind, x: res.animal.x, z: res.animal.z });
    }
    const earnedCatch = wallet.earn("ride", res.coins);
    const coinsBeforeGoals = wallet.coins;
    sportGoals.hit("catch");
    if (this.huntSneaking) sportGoals.hit("sneak_catch");
    if (this.huntScoped) sportGoals.hit("scope_catch");
    if (res.distanceM >= 45) sportGoals.hit("long_shot");
    const period = timePeriodOf(cityHourOf(this.city, devTune().hour));
    if (period === "night" && (res.animal.kind === "boar" || res.animal.kind === "wolf")) sportGoals.hit("night_catch");
    sportGoals.hit("species_kinds", Object.values(this.huntingStore.getRecords()).filter((r) => r && r.count > 0).length);
    sportGoals.points(this.huntingStore.getTotalPoints());
    const finishedJobs = this.huntingStore.advanceForesterJobs({
      kind: res.animal.kind,
      sneaking: this.huntSneaking,
      distanceM: res.distanceM,
      period,
    });
    for (const job of finishedJobs) {
      wallet.earn("goal", job.rewardCoins);
      this.huntingUi.showAlert("Förster-Auftrag erledigt: " + job.title + " (+" + job.rewardCoins + " Taler)", 3600);
    }
    const goalBonusCoins = Math.max(0, wallet.coins - coinsBeforeGoals);

    const catchEntry: HuntingCatch = {
      kind: res.animal.kind,
      name: spec.name,
      weightKg: res.weightKg,
      sizeCm: res.sizeCm,
      distanceM: res.distanceM,
      coins: earnedCatch > 0 ? earnedCatch : res.coins,
      bonusCoins: goalBonusCoins,
      meatFood: this.city.services.includes(ServiceKind.Butcher) ? Math.max(1, Math.min(8, Math.round(res.weightKg / 22))) : 0,
      points: res.points,
      isNewSpecies,
      isNewRecord,
      at: Date.now(),
    };
    const count = this.huntingStore.getRecord(res.animal.kind)?.count ?? 1;
    this.huntingUi.showCatchCard(catchEntry, count);
    return { hit: true, kind: res.animal.kind, coins: catchEntry.coins, bonusCoins: goalBonusCoins };
  }

  private showShot(origin: THREE.Vector3, dir: THREE.Vector3, animal: { kind: HuntingAnimalKind; x: number; y: number; z: number } | null, range: number, bow: boolean): void {
    const end = new THREE.Vector3();
    let lands = true;
    if (animal) end.set(animal.x, animal.y + HUNTING_SPECIES_BY_KIND[animal.kind].hitHeight, animal.z);
    else {
      const ground = pickCityTerrainRay(this.city, origin, dir);
      const far = ground ? Math.hypot(ground.point.x - origin.x, ground.point.y - origin.y, ground.point.z - origin.z) : Infinity;
      lands = far <= range;
      end.copy(origin).addScaledVector(dir, Math.min(far, range));
    }
    // Through the scope the barrel lies just below the picture
    const from = this.walk.muzzle(new THREE.Vector3()) ?? origin.clone().addScaledVector(dir, 1.6).add(new THREE.Vector3(0, -0.28, 0));
    this.view.shot.fire(from, end, lands, bow);
    this.walk.recoil(bow ? 0.25 : this.huntScoped ? 0.5 : 1);
    this.huntingUi.pulseCross(animal !== null);
  }

  private stepHunting(dt: number): void {
    this.view.shot.update(dt);
    if (this.huntShotCooldown > 0) this.huntShotCooldown = Math.max(0, this.huntShotCooldown - dt);
    const inWalk = this.walk.active && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active;
    const focusX = inWalk ? this.walk.x : this.camera.target.x;
    const focusZ = inWalk ? this.walk.z : this.camera.target.z;
    const hunterSpeed = inWalk ? this.walk.currentSpeed : 0;
    if (this.huntStandDeck) {
      if (!inWalk || this.city.services[this.huntStandDeck.cell] !== ServiceKind.HuntingStand) {
        this.huntStandDeck = null;
      } else {
        const dx = this.walk.x - this.huntStandDeck.x;
        const dz = this.walk.z - this.huntStandDeck.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.1) {
          this.walk.x = this.huntStandDeck.x + (dx / d) * 1.1;
          this.walk.z = this.huntStandDeck.z + (dz / d) * 1.1;
        }
      }
    }
    const weapon = HUNTING_WEAPON_BY_ID[this.huntingStore.getWeaponId()];
    const scope = HUNTING_SCOPE_BY_ID[this.huntingStore.getScopeId()];
    const camo = HUNTING_CAMO_BY_ID[this.huntingStore.getCamoId()];
    const lure = HUNTING_LURE_BY_ID[this.huntingStore.getLureId()];
    const attack = this.huntingSim.update(
      dt,
      this.city,
      focusX,
      focusZ,
      {
        active: inWalk && this.huntActive,
        x: this.walk.x,
        y: this.walk.y,
        z: this.walk.z,
        speed: hunterSpeed,
        sneaking: this.huntSneaking,
        shotFired: this.huntShotJustFired,
        shotNoiseRadius: weapon.noiseRadius,
        camoFactor: camo.senseMult,
        onStand: this.huntStandDeck !== null,
      },
      devTune().hour,
    );
    this.huntShotJustFired = false;

    if (attack && inWalk && this.huntActive) {
      const lost = wallet.lose(attack.penaltyCoins);
      playSfx("land");
      const msg = lost > 0
        ? attack.name + " hat dich erwischt! -" + lost + " Taler"
        : attack.name + " hat dich erwischt! (-" + attack.penaltyCoins + " Taler)";
      this.huntingUi.showAlert(msg, 3400);
    }

    if (this.huntingSim.whiteStagSighting) {
      this.huntingSim.whiteStagSighting = null;
      const sightMsg = "Sichtung im Wald: Der Legendäre Weiße Hirsch! (Gold-Trophäe & 180 Taler)";
      if (inWalk && this.huntActive) this.huntingUi.showAlert(sightMsg, 4200);
      else this.flash(sightMsg);
    }
    const raidEv = this.huntingSim.stepBoarRaid(dt, this.city, true);
    if (raidEv === "started") {
      const warn = "Flurschaden-Warnung! Wildschweine verwüsten die Felder — vertreib sie beim Jagen (+90 Taler)!";
      if (inWalk && this.huntActive) this.huntingUi.showAlert(warn, 4500);
      else this.flash(warn);
    } else if (raidEv === "cleared") {
      wallet.earn("goal", this.huntingSim.boarRaid.rewardCoins);
      const okMsg = "Felder gerettet! Wildschweine vertrieben (+90 Taler vom Förster).";
      if (inWalk && this.huntActive) this.huntingUi.showAlert(okMsg, 4000);
      else this.flash(okMsg);
    }
    if (inWalk && this.huntActive) {
      this.huntingSim.updateDog(dt, this.city, this.walk.x, this.walk.z, this.walk.yaw);
    }
    this.view.hunting.paint(this.huntingSim.animals, this.camera.camera.position, inWalk ? 1.0 : 1.35);
    this.view.hunting.paintDog(this.huntingSim.dog);

    if (inWalk && this.huntActive) {
      const windAng = windDirAt(this.city.tick);
      const relWindDeg = ((windAng - this.walk.yaw) * 180) / Math.PI;
      const noiseLevel: "quiet" | "mid" | "loud" =
        hunterSpeed <= 0.4 || this.huntSneaking || camo.senseMult < 0.5 ? "quiet" : hunterSpeed > 7.2 ? "loud" : "mid";
      const chaser = this.huntingSim.animals.find((a) => a.state === "chase");
      this.huntingUi.update({
        windDeg: relWindDeg,
        windStrength: windAt(this.city.tick),
        noiseLevel,
        stockPct: this.huntingStore.getStock() * 100,
        scoped: this.huntScoped,
        sneaking: this.huntSneaking,
        weaponShortName: weapon.shortName,
        scopeZoomLabel: scope.zoomLabel,
        camoActive: camo.id !== "camo_none",
        hasLure: lure.id !== "lure_none",
        lureActive: this.huntingSim.isLureActive(),
        lureCooldownSec: this.huntingSim.getLureCooldown(),
        chasingPredator: chaser ? HUNTING_SPECIES_BY_KIND[chaser.kind].name : null,
        dogActive: this.huntingSim.dog.active,
        track: this.huntTrack(weapon.maxRange),
        nearStand: findNearbyHuntingStand(this.city, this.walk.x, this.walk.z) !== null,
        onStand: this.huntStandDeck !== null,
      });
    }
  }

  private huntTrackId = -1;
  private readonly huntTrackAt = new THREE.Vector3();

  /** The nearest animal for the sign on the screen. The dog smells farther and knows what it is. */
  private huntTrack(range: number): HuntingTrack | null {
    const dog = this.huntingSim.dog.active;
    let best: HuntingAnimal | null = null;
    let bestD = dog ? 120 : 60;
    for (const a of this.huntingSim.animals) {
      if (a.state === "fallen") continue;
      // The one shown stays shown until another is clearly closer
      const d = Math.hypot(a.x - this.walk.x, a.z - this.walk.z) * (a.id === this.huntTrackId ? 0.8 : 1);
      if (d >= bestD) continue;
      best = a;
      bestD = d;
    }
    this.huntTrackId = best?.id ?? -1;
    if (!best) return null;
    const distM = Math.round(Math.hypot(best.x - this.walk.x, best.z - this.walk.z));
    const way = Math.atan2(this.walk.x - best.x, this.walk.z - best.z) - this.walk.yaw;
    const turn = -Math.atan2(Math.sin(way), Math.cos(way));
    const cam = this.camera.camera;
    cam.updateMatrixWorld();
    const p = this.huntTrackAt.set(best.x, best.y + 2.2, best.z).project(cam);
    const seen = Math.abs(turn) < 1.4 && p.z < 1 && Math.abs(p.x) < 0.96 && Math.abs(p.y) < 1;
    return {
      name: dog ? HUNTING_SPECIES_BY_KIND[best.kind].name : null,
      distM,
      at: seen ? { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight - 10 } : null,
      turn,
      inRange: distM <= range,
    };
  }

  private lookForFinds(): void {
    const now = performance.now();
    if (now < this.findsAt || !this.activeCityId || this.city.progress?.off) return;
    this.findsAt = now + 120;
    const season = viewSeason(this.city.tick);
    const names = FIND_NAMES[season.id];
    const round = season.id === seasonOf(this.city).id ? season.round : 4000 + SEASONS.indexOf(season.id);
    if (this.finds.sync(this.city, this.activeCityId, round, this.view.houses)) this.view.seasonDecor.setFinds(this.finds.open);
    const at = this.walk.active ? { x: this.walk.x, y: this.walk.y - WALK_EYE, z: this.walk.z } : this.camera.target;
    const got = this.finds.take(at.x, at.y, at.z);
    if (!got) return;
    this.view.seasonDecor.setFinds(this.finds.open);
    playSfx(got.last ? "achievement" : "cash");
    const coins = FIND_COINS + (got.last ? FIND_ALL_COINS : 0);
    wallet.earn("goal", FIND_COINS);
    if (got.last) wallet.earn("goal", FIND_ALL_COINS);
    const text = got.last ? `Alle ${got.found} ${names[1]} gefunden! +${coins} Taler` : `${names[0]} gefunden, ${got.found} von ${this.finds.total}. +${coins} Taler`;
    if (this.walk.active) this.walk.say(text);
    else this.flash(text);
  }

  /** Tells when a new season begins. */
  private tellSeason(): void {
    const { id, left } = viewSeason(this.city.tick);
    const key = `${this.activeCityId}:${id}`;
    const before = this.toldSeason;
    this.toldSeason = key;
    if (left === null || key === before || before.split(":")[0] !== this.activeCityId) return;
    playSfx("event");
    this.flash(`Es wird ${SEASON_INFO[id].name}. ${SEASON_INFO[id].note}`);
  }

  private scrubWall(): void {
    const old = this.graffiti.here;
    if (old) this.view.wallTags.forget();
    if (old && this.applyLocal({ type: "tag", drop: old.id }, true).ok) {
      playSfx("whoosh");
      this.walk.say("Sauber! Die Wand ist wieder frei.");
    }
  }

  private dropOfficer(id: string): void {
    this.callLayer.show(id, []);
    this.farOfficers.get(id)?.officer.dispose();
    this.farOfficers.delete(id);
    this.chaseTold.delete(id);
  }

  /** Policemen after friends. */
  private readonly farOfficers = new Map<string, FarOfficer>();
  private readonly chaseTold = new Set<string>();
  private graffiti!: Graffiti;

  private updatePierBoardHud(onPier: boolean): void {
    if (!onPier || !this.walk.active) {
      if (this.pierBoardBar) this.pierBoardBar.hidden = true;
      return;
    }
    if (!this.pierBoardBar) {
      const wrap = document.createElement("div");
      wrap.id = "pier-board-bar";
      const coarseBar = window.matchMedia("(pointer: coarse)").matches;
      wrap.style.cssText = coarseBar
        ? "position:fixed;left:50%;bottom:max(230px,calc(env(safe-area-inset-bottom) + 220px));transform:translateX(-50%);z-index:38;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;max-width:calc(100vw - 24px);"
        : "position:fixed;left:50%;bottom:max(78px,calc(env(safe-area-inset-bottom) + 66px));transform:translateX(-50%);z-index:38;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;max-width:calc(100vw - 24px);";
      const hint = document.createElement("div");
      hint.style.cssText = "background:rgba(42,35,44,0.86);color:#faf6ee;font:600 12px/1.3 system-ui,sans-serif;padding:5px 11px;border-radius:999px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.24);";
      hint.textContent = window.matchMedia("(pointer: coarse)").matches ? "Mit Brett am Pier: Über das Geländer springen für einen Caveman in die Welle!" : "Mit Brett am Pier: Über das Geländer springen (Leertaste / C) für einen Caveman in die Welle!";
      hint.hidden = true;
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:8px;pointer-events:auto;";
      const boardBtn = document.createElement("button");
      boardBtn.type = "button";
      boardBtn.dataset.pierAct = "board";
      boardBtn.style.cssText = "border:0;border-radius:999px;padding:9px 14px;background:#2f9c9c;color:#faf6ee;font:700 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.28);white-space:nowrap;";
      boardBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.togglePierBoard();
      });
      const caveBtn = document.createElement("button");
      caveBtn.type = "button";
      caveBtn.dataset.pierAct = "caveman";
      caveBtn.textContent = window.matchMedia("(pointer: coarse)").matches ? "Caveman!" : "Caveman! (C)";
      caveBtn.style.cssText = "border:0;border-radius:999px;padding:9px 15px;background:#d9482c;color:#faf6ee;font:800 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.3);white-space:nowrap;";
      caveBtn.hidden = true;
      caveBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.triggerPierCaveman();
      });
      row.append(boardBtn, caveBtn);
      wrap.append(hint, row);
      document.body.append(wrap);
      this.pierBoardBar = wrap;
      this.pierBoardHint = hint;
      this.pierBoardBtn = boardBtn;
      this.pierCavemanBtn = caveBtn;
    }
    const carrying = this.walk.carryingBoard;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.pierBoardBar.hidden = false;
    if (this.pierBoardBtn) this.pierBoardBtn.textContent = (carrying ? "Brett ablegen" : "Surfbrett unter den Arm") + (window.matchMedia("(pointer: coarse)").matches ? "" : " (B)");
    if (this.pierCavemanBtn) this.pierCavemanBtn.hidden = !carrying;
    if (this.pierBoardHint) this.pierBoardHint.hidden = !carrying;
    if (carrying && this.pierBoardHint) {
      this.pierBoardHint.textContent = this.pierWaveNear()
        ? (coarse ? "Welle neben dem Pier: Caveman landet direkt in der Welle!" : "Welle neben dem Pier: Caveman (C / Leertaste) landet direkt in der Welle!")
        : (coarse ? "Mit Brett am Pier: Warte auf eine Welle, dann Caveman – der Sprung zielt auf die nächste Welle." : "Mit Brett am Pier: Warte auf eine Welle, dann Caveman (C / Leertaste) – der Sprung zielt auf die nächste Welle.");
    }
    if (carrying && this.pierCavemanBtn) this.pierCavemanBtn.textContent = (this.pierWaveNear() ? "Caveman in die Welle!" : "Caveman!") + (window.matchMedia("(pointer: coarse)").matches ? "" : " (C)");
  }

  private togglePierBoard(): void {
    if (!this.walk.active) return;
    const next = !this.walk.carryingBoard;
    this.walk.setCarryBoard(next);
    playSfx("click");
    if (next) this.flash(window.matchMedia("(pointer: coarse)").matches ? "Surfbrett unter dem Arm! Spring übers Geländer für einen Caveman in die Welle." : "Surfbrett unter dem Arm! Spring übers Geländer (Leertaste oder C) für einen Caveman in die Welle.");
    this.updatePierBoardHud(pierDeckY(this.city, this.walk.x, this.walk.z) !== null);
  }

  private triggerPierCaveman(): void {
    if (!this.walk.active || !this.walk.carryingBoard) return;
    const x = this.walk.x;
    const z = this.walk.z;
    const deckY = pierDeckY(this.city, x, z);
    if (deckY === null) return;
    // Jump direction: facing direction if it leads over water, otherwise perpendicular off the pier side
    let dx = -Math.sin(this.walk.yaw);
    let dz = -Math.cos(this.walk.yaw);
    const aheadX = x + dx * 4.5;
    const aheadZ = z + dz * 4.5;
    if (pierDeckY(this.city, aheadX, aheadZ) !== null) {
      // Looking along the pier: leap sideways off the right railing into the waves!
      const rx = Math.cos(this.walk.yaw);
      const rz = -Math.sin(this.walk.yaw);
      dx = rx;
      dz = rz;
    }
    let launchX = x + dx * 4.8;
    let launchZ = z + dz * 4.8;
    const aimed = this.aimPierCaveman(x, z, dx, dz);
    if (aimed) {
      launchX = aimed.x;
      launchZ = aimed.z;
      dx = aimed.dirX;
      dz = aimed.dirZ;
    }
    this.wasOnPier = false;
    this.updatePierBoardHud(false);
    this.walk.exit();
    this.startSurfing(-1, { x: launchX, z: launchZ }, { x: launchX, y: deckY + 1.1, z: launchZ, dirX: dx, dirZ: dz });
  }

  /** Aim a Caveman at the nearest wave beside the pier, on its shore-side face, so the landing is in the wave. */
  private aimPierCaveman(x: number, z: number, dx: number, dz: number): { x: number; z: number; dirX: number; dirZ: number } | null {
    this.view.surfWaves.sync(this.city);
    const sim = this.view.surfWaves.nearest(x, z);
    if (!sim) return null;
    const here = sim.worldToLocal(x, z);
    let best: { gap: number; along: number; depth: number; peel: number } | null = null;
    for (const w of sim.waves) {
      if (!w.active || w.envelope < 0.35 || w.progress < 0.12 || w.progress > sim.runOut - 0.08) continue;
      const crest = sim.crestDepth(w, here.along);
      const gap = Math.abs(crest - here.depth);
      if (gap > 70) continue;
      if (!best || gap < best.gap) best = { gap, along: here.along, depth: crest, peel: sim.spot.peelDir };
    }
    if (!best) return null;
    // Shore-side face, a few metres in front of the crest.
    let along = best.along;
    let depth = best.depth - 3.2;
    let at = sim.localToWorld(along, depth);
    // Stay off the deck itself.
    if (pierDeckY(this.city, at.x, at.z) !== null) {
      const side = sim.worldToLocal(x + dx * 8, z + dz * 8);
      along = here.along + Math.sign(side.along - here.along || 1) * 9;
      at = sim.localToWorld(along, depth);
    }
    if (pierDeckY(this.city, at.x, at.z) !== null) {
      at = { x: x + dx * 6.5, z: z + dz * 6.5 };
    }
    const dirX = sim.spot.alongDirX * best.peel * 0.75 + sim.spot.shoreDirX * 0.55;
    const dirZ = sim.spot.alongDirZ * best.peel * 0.75 + sim.spot.shoreDirZ * 0.55;
    const len = Math.hypot(dirX, dirZ) || 1;
    return { x: at.x, z: at.z, dirX: dirX / len, dirZ: dirZ / len };
  }

  private pierWaveNear(): boolean {
    const sim = this.view.surfWaves.nearest(this.walk.x, this.walk.z);
    if (!sim) return false;
    const here = sim.worldToLocal(this.walk.x, this.walk.z);
    for (const w of sim.waves) {
      if (!w.active || w.envelope < 0.35 || w.progress < 0.12) continue;
      if (Math.abs(sim.crestDepth(w, here.along) - here.depth) < 28) return true;
    }
    return false;
  }

  private takeOffer(): void {
    const offer = this.offer;
    if (!offer) return;
    playSfx("click");
    if (offer.act === "wall") {
      if (this.graffiti.spraying) {
        this.graffiti.stop();
        this.walk.say("Aufgehört. Das Graffiti ist nicht fertig.");
      } else {
        this.walk.releaseLock();
        this.atelier.show("tag");
      }
      return;
    }
    if (offer.act === "talk") {
      this.walk.releaseLock();
      if (this.person) this.talkCard.show(this.person);
      this.offer = null;
      this.walk.offer(null);
      return;
    }
    if (offer.act === "ferris" && offer.wheel) {
      const wheel = offer.wheel;
      const yaw = this.walk.yaw;
      this.offer = null;
      this.walk.offer(null);
      this.walk.exit();
      this.pierWheel.start(wheel, yaw);
      return;
    }
    if (offer.act === "pier_jump" && offer.splash) {
      const splash = offer.splash;
      this.offer = null;
      this.walk.offer(null);
      this.walk.exit();
      this.startSurfing(-1, splash);
      return;
    }
    if (offer.act === "home") return this.enterHome(this.homeAt(offer.cell));
    if (offer.act !== "open") {
      this.startSnowboarding(offer.cell, offer.act === "up", offer.mid);
      return;
    }
    this.showCell(cellCoords(this.city, offer.cell));
    this.walk.releaseLock();
  }

  /** Fence or wall being drawn: from grid point to grid point. `value` -1 takes away. */
  private fenceDraft: { id: number; value: number; from: { gx: number; gy: number }; spot: number; ids: number[] } | null = null;

  /** What the tool in hand puts up, null = it is no fence. The gate has no kind of its own. */
  private get fenceValue(): number | null {
    const kind = FENCE_KINDS.findIndex((entry) => `fence_${entry.id}` === this.tool);
    return kind >= 0 ? kind : null;
  }

  /** The standing piece under the pointer: on the ground or anywhere up its side, the one in front first. */
  private fenceUnder(clientX: number, clientY: number, room: number): number | null {
    const saved = this.city.progress?.fences;
    const pt = saved && this.pickWorldPoint(clientX, clientY);
    if (!saved || !pt) return null;
    const eye = this.camera.camera.position;
    const ground = sampleLiveTerrainHeight(this.city, pt.x, pt.z);
    for (const up of [3, 2.3, 1.6, 1, 0.5, 0]) {
      const t = up / Math.max(1, eye.y - ground);
      const [x, z] = [pt.x + (eye.x - pt.x) * t, pt.z + (eye.z - pt.z) * t];
      const id = nearestFence(this.city, x, z);
      const value = saved[id];
      if (value === undefined || fenceProblem(this.city, id) || up > FENCE_KINDS[value & 15]!.tall) continue;
      const { gx, gy, dir } = fenceAt(this.city, id);
      const p = fencePoint(this.city, gx, gy);
      if (Math.abs(dir === 0 ? z - p.z : x - p.x) <= room) return id;
    }
    return null;
  }

  private beginFence(event: PointerEvent): boolean {
    const building = this.tool.startsWith("fence_");
    if (!building && this.tool !== "bulldoze") return false;
    const pt = this.pickWorldPoint(event.clientX, event.clientY);
    if (!pt) return building;
    const room = event.pointerType === "mouse" ? 0.9 : 1.6;
    if (this.tool === "fence_tor") {
      this.turnGate(this.fenceUnder(event.clientX, event.clientY, 2));
      return true;
    }
    const near = building ? null : this.fenceUnder(event.clientX, event.clientY, room);
    if (!building && near === null) return false;
    this.fenceDraft = { id: event.pointerId, value: this.fenceValue ?? -1, from: nearestFencePoint(this.city, pt.x, pt.z), spot: near ?? nearestFence(this.city, pt.x, pt.z), ids: [] };
    this.canvas.setPointerCapture(event.pointerId);
    this.dragFence(event);
    return true;
  }

  private dragFence(event: PointerEvent): void {
    const draft = this.fenceDraft;
    const pt = draft && this.pickWorldPoint(event.clientX, event.clientY);
    if (!draft || !pt) return;
    const to = nearestFencePoint(this.city, pt.x, pt.z);
    const line = fenceLine(this.city, draft.from.gx, draft.from.gy, to.gx, to.gy);
    const saved = this.city.progress?.fences;
    draft.ids = line.length > 0 ? line : [draft.spot];
    if (draft.value < 0) draft.ids = draft.ids.filter((id) => saved?.[id] !== undefined);
    this.view.fences.show(this.city, draft.ids, draft.value);
    this.statusUntil = 0;
    this.hud.setStatus(this.fenceHint());
    this.paintBuildCursor(event.clientX, event.clientY);
  }

  private hoverFence(event: PointerEvent): void {
    const value = this.fenceValue;
    const pt = this.panMode || this.orbitMode ? null : this.pickWorldPoint(event.clientX, event.clientY);
    const gate = pt && value === null ? this.fenceUnder(event.clientX, event.clientY, 2) : null;
    if (!pt || (value === null && gate === null)) return this.view.fences.show(this.city, [], 0);
    this.view.fences.show(this.city, [gate ?? nearestFence(this.city, pt.x, pt.z)], value ?? (this.city.progress!.fences![gate!]! ^ FENCE_GATE));
  }

  /** Pieces and price of the line in hand. */
  private fenceHint(): string {
    const draft = this.fenceDraft;
    if (!draft) return this.tool === "fence_tor" ? "Zaun oder Mauer antippen" : `${fenceCost(this.fenceValue ?? 0)} € pro Stück · ziehen`;
    const count = (n: number): string => (n === 1 ? "1 Stück" : `${n} Stück`);
    if (draft.value < 0) return `${count(draft.ids.length)} abreißen`;
    const { changed, spent } = changeFences(this.city, draft.ids.flatMap((id) => [id, draft.value]));
    return changed === 0 ? fenceProblem(this.city, draft.ids[0]!) ?? "Steht schon" : `${count(changed)} · ${spent.toLocaleString("de-DE")} €`;
  }

  private endFence(build: boolean): void {
    const draft = this.fenceDraft;
    this.fenceDraft = null;
    this.view.fences.show(this.city, [], 0);
    this.hideBuildCursor();
    if (!draft || !build || draft.ids.length === 0) return;
    this.putFences(draft.ids.flatMap((id) => [id, draft.value]), draft.value < 0 ? "Abriss" : FENCE_KINDS[draft.value]!.name);
  }

  private turnGate(id: number | null): void {
    if (id === null) {
      playSfx("reject");
      return this.flash("Tippe auf einen Zaun oder eine Mauer, dort kommt das Tor hinein.");
    }
    this.putFences([id, this.city.progress!.fences![id]! ^ FENCE_GATE], "Tor");
  }

  private putFences(set: number[], label: string): void {
    const before = this.city.progress?.fences ?? {};
    const back: number[] = [];
    for (let i = 0; i < set.length; i += 2) back.push(set[i]!, before[set[i]!] ?? -1);
    const first = set[1]! >= 0 && !(set[1]! & FENCE_GATE) ? fenceProblem(this.city, set[0]!) : null;
    const result = this.applyLocal({ type: "fence", set }, true);
    if (!result.ok) {
      playSfx("reject");
      return this.flash(result.reason === "funds" ? REASONS.funds ?? "Dafür reicht das Geld nicht." : first ?? "Hier steht das schon.");
    }
    if (set[1]! < 0) playSfx("demolish");
    else playSound(buildSound(this.tool));
    this.offerUndo({ cells: [], layer: "bulldoze", label, spent: 0, back: { type: "fence", set: back } });
  }

  /** First-person click: Lupe opens the cell; a build tool places one field under the crosshair/tap. */
  private walkAct(clientX: number, clientY: number): boolean {
    const cell = this.pick({ clientX, clientY });
    if (!cell) {
      if (this.tool === "fill") this.flash(MAP_END);
      return false;
    }
    if (this.tool === "inspect") {
      this.anchor = cell;
      this.pickInspect();
      // Release pointer lock when a side panel opened so the player can use it.
      return this.focus === "cell" || this.cityFb.isOpen || this.parkView.gateOpen || this.zooView.open;
    }
    if (this.tool.startsWith("fence_") || this.tool === "bulldoze") {
      const pt = this.pickWorldPoint(clientX, clientY);
      const near = this.fenceUnder(clientX, clientY, 1.3);
      if (this.tool === "fence_tor") this.turnGate(near);
      else if (this.tool !== "bulldoze" && pt) this.putFences([nearestFence(this.city, pt.x, pt.z), this.fenceValue ?? 0], this.toolLabel());
      else if (near !== null) this.putFences([near, -1], "Abriss");
      if (this.tool !== "bulldoze" || near !== null) return false;
    }
    this.erasing = false;
    this.anchor = cell;
    this.painted.clear();
    this.denied.clear();
    this.updateStroke(cell);
    this.commit();
    return false;
  }

  private resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.view.resize(width, height);
    this.mineScene?.resize(width, height);
    this.camera.resize(width, height);
  }

  private setTool(tool: ToolId): void {
    if (tool !== "pier" && this.pierDraft) {
      this.pierDraft = null;
      this.view.piers.setPreview(null, true);
    }
    if (this.tool.startsWith("fence_")) this.view.fences.show(this.city, [], 0);
    this.fenceDraft = null;
    this.homeToMove = null;
    if (tool.startsWith("skate_")) return this.buildStreet(tool.slice(6) as SkateKind);
    if (tool.startsWith("reef_")) return this.editReef(Number(tool.slice(5)));
    if (tool === "wake_custom_rail") return this.editCustomRail(null);
    if (tool.startsWith("wake_")) return tool === "wake_cable" ? this.editRoute(null, null, { speed: 1, price: CABLE_PRICE.start }) : tool === "wake_route" ? this.editRoute(undefined, null) : this.buildStreet(("wake_" + tool.slice(5)) as SkateKind, undefined, true);
    if (tool === "train") {
      this.setTool("inspect");
      return this.trainCard.show(null);
    }
    this.tool = tool;
    this.skiLiftFirstCell = null;
    this.liftPair = null;
    this.liftDrag = null;
    this.liftBranch = null;
    this.view.setSkiLiftPreview(this.city, null, null, true);
    this.cityPlacement.setTool(isCityToolRotatable(tool), 0);
    this.buildTurn = 0;
    this.funparkTurn = 0;
    this.cityConfirmBar?.hide();
    this.hud.setTool(tool);
    const tfMode = this.terraformModeOf(tool);
    if (this.tfBar) {
      this.tfBar.hidden = !tfMode;
      if (tfMode) {
        this.lastBrush = tool;
        this.paintTerraformBar();
        this.positionTerraformBar();
        requestAnimationFrame(() => this.positionTerraformBar());
      }
    }
    if (!tfMode) this.view.setTerrainBrush(null);
    if (this.panMode) {
      this.panMode = false;
      this.hud.setPanMode(false);
    }
    if (this.orbitMode) {
      this.orbitMode = false;
      this.hud.setOrbitMode(false);
    }
    this.lastBuildTap = 0;
    this.refreshHint();
    this.cancelStroke(false);
    if (tool === "inspect") this.hideBuildCursor();
    this.updateBuildModeBar();
    this.positionTerraformBar();
    this.publish(this.currentMeta());
  }

  /** The figures of the last publish while the city has not moved on; adding them all up again takes some 10 ms. */
  private currentMeta(): SimMeta {
    const last = this.lastPublish;
    if (last && last.city === this.city && last.tick === this.city.tick && last.revision === this.city.revision) return last.meta;
    return buildMeta(this.city);
  }

  private lastPublish: { meta: SimMeta; city: CityState; tick: number; revision: number } | null = null;

  /** 0.174: Mount compact Parkschild build-mode bar & subtle 6s Rückgängig pill above the bottom dock. */
  private initBuildModeUi(): void {
    const bar = document.createElement("div");
    bar.id = "city-build-banner";
    bar.className = "city-build-banner";
    bar.hidden = true;
    bar.setAttribute("role", "status");
    bar.innerHTML = `
      <span class="cbb-tag">BAUMODUS</span>
      <b class="cbb-label"></b>
      <span class="cbb-fill-modes" hidden>
        <button type="button" class="cbb-fmode active" data-fill-mode="rect" aria-pressed="true">Fläche</button>
        <button type="button" class="cbb-fmode" data-fill-mode="line" aria-pressed="false">Linie</button>
      </span>
      <button type="button" class="cbb-exit" aria-label="Baumodus beenden">× <span>Beenden</span></button>
    `;
    bar.querySelectorAll<HTMLButtonElement>(".cbb-fmode").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.fillMode === "line" ? "line" : "rect";
        this.fillMode = next;
        playSfx("click");
        this.updateBuildModeBar();
        this.refreshHint();
      });
    });
    bar.querySelector<HTMLButtonElement>(".cbb-exit")?.addEventListener("click", () => {
      playSfx("click");
      this.setTool("inspect");
    });
    document.body.append(bar);
    this.buildModeBar = bar;

    const pill = document.createElement("button");
    pill.id = "city-undo-pill";
    pill.type = "button";
    pill.className = "city-undo-pill";
    pill.hidden = true;
    pill.setAttribute("aria-label", "Letzte Platzierung rückgängig machen");
    pill.addEventListener("click", () => this.performUndo());
    document.body.append(pill);
    this.undoPill = pill;
    this.updateBuildModeBar();
  }

  private updateBuildModeBar(fillCount?: number, fillTotal?: number): void {
    if (!this.buildModeBar) return;
    const active = this.tool !== "inspect";
    this.buildModeBar.hidden = !active;
    if (!active) return;
    const modeWrap = this.buildModeBar.querySelector<HTMLElement>(".cbb-fill-modes");
    if (modeWrap) {
      modeWrap.hidden = this.tool !== "fill";
      modeWrap.querySelectorAll<HTMLButtonElement>(".cbb-fmode").forEach((btn) => {
        const on = btn.dataset.fillMode === this.fillMode;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    const labelEl = this.buildModeBar.querySelector<HTMLElement>(".cbb-label");
    if (labelEl) {
      if (this.tool === "fill" && fillCount !== undefined && fillCount > 0 && fillTotal !== undefined) {
        labelEl.textContent = `Aufschütten · ${fillCount} ${fillCount === 1 ? "Feld" : "Felder"} · ${fillTotal.toLocaleString("de-DE")} €`;
      } else {
        const unitCost = this.tool === "bulldoze" ? 0 : this.cellCost(-1);
        labelEl.textContent = unitCost > 0
          ? `${this.toolLabel()} · ${unitCost.toLocaleString("de-DE")} €`
          : this.toolLabel();
      }
    }
  }

  private offerUndo(entry: UndoEntry): void {
    this.lastUndo = entry;
    if (this.undoTimer !== null) window.clearTimeout(this.undoTimer);
    this.undoPill.innerHTML = `<b>Rückgängig</b><span>${entry.label}</span>`;
    this.undoPill.hidden = false;
    this.undoPill.classList.remove("fading");
    void this.undoPill.offsetWidth;
    this.undoPill.classList.add("fading");
    this.undoTimer = window.setTimeout(() => {
      this.undoPill.hidden = true;
      this.undoPill.classList.remove("fading");
      this.lastUndo = null;
      this.undoTimer = null;
    }, 6200);
  }

  private performUndo(): void {
    const entry = this.lastUndo;
    if (!entry) return;
    this.lastUndo = null;
    if (this.undoTimer !== null) {
      window.clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
    this.undoPill.hidden = true;
    this.undoPill.classList.remove("fading");
    const fundsBefore = this.city.funds;
    if (entry.back) {
      const res = applyCommand(this.city, entry.back);
      if (!res.ok) return void this.flash("Das lässt sich nicht mehr zurücknehmen.");
      this.city.funds += Math.max(0, entry.spent - Math.max(0, this.city.funds - fundsBefore));
      playSfx("demolish");
      if (this.mode === "single") this.rememberWorker(true);
      if (this.mode === "multi") this.socket?.emit("command", { id: crypto.randomUUID(), command: entry.back, ...(entry.spent > 0 ? { undo: true } : {}) });
      this.publish();
      return;
    }
    const undoCmd: Command = entry.layer === "bulldoze"
      ? { type: "bulldoze", cells: entry.cells }
      : { type: "strip", cells: entry.cells, layer: entry.layer };
    const res = applyCommand(this.city, undoCmd);
    if (res.applied.length > 0) {
      // In a shared city the server gives the same full refund (see lastBuild in rooms.ts)
      if (entry.spent > 0) {
        const alreadyRefunded = Math.max(0, this.city.funds - fundsBefore);
        const topUp = Math.max(0, entry.spent - alreadyRefunded);
        if (topUp > 0) this.city.funds += topUp;
      }
      refreshUtilities(this.city);
      this.view.noteDemolished(res.applied);
      playSfx("demolish");
      if (this.mode === "single") this.rememberWorker(true);
      if (this.mode === "multi") this.socket?.emit("command", { id: crypto.randomUUID(), command: undoCmd, undo: true });
      this.publish();
    }
  }

    private liveOverlays(): OverlayFlags {
    return {
      zones: this.overlays.zones,
      power: this.overlays.power || this.tool === "line" || isPlant(SERVICES[this.tool]) || this.tool === "battery",
      water: this.overlays.water || this.tool === "pipe" || this.tool === "water",
      mood: this.overlays.mood,
      services: this.overlays.services,
      logistics: this.overlays.logistics,
      contour: this.overlays.contour,
      wind: this.overlays.wind || this.tool === "windmill",
      surf: this.overlays.surf,
      traffic: this.overlays.traffic,
    };
  }

  private adoptCity(cells: Uint8Array, meta: SimMeta): void {
    writeCity(this.city, cells, meta);
    afterLoadCity(this.city);
    this.lastPublish = null; // Same city object, other island
    this.restoreStormDamage();
      this.restoreHuntingProgress();
  }

  private restoreStormDamage(): void {
    this.stormDamage.restore(this.city);
    this.stormWorkers.length = 0;
    this.stormSaveDirty = false;
    this.stormRepairPending = [];
    this.stormNetLoading = false;
    this.stormFlight = null;
    this.stormSent = stormDamageMap(this.city.progress?.stormDamage);
    this.stormSyncAt = 0;
  }

  /** Server-hosted cities (also solo ones) save their damage on the server: send only what changed. */
  private sendStormDamage(force = false): void {
    if (this.mode !== "multi" || !this.cityReady || this.stormNetLoading || !this.socket?.connected) return;
    if (this.stormDamage.count() === 0 && this.stormSent.size === 0) return;
    if (this.stormFlight && !force) return;
    const now = performance.now();
    if (!force && now - this.stormSyncAt < 400) return;
    this.stormSyncAt = now;
    const current = this.stormDamage.list();
    const changes = diffStormDamage(this.stormSent, current);
    if (changes.length === 0) return;
    if (!force && now - this.stormProgressSentAt < 1500) {
      const structural = changes.some((c) => c.op !== "update" || !sameStormDamage(this.stormSent.get(c.cell), c.damage, true));
      if (!structural) return;
    }
    let paid = 0;
    for (const c of changes) {
      if (c.damage?.paid && !this.stormSent.get(c.cell)?.paid) paid += c.damage.repairCost;
    }
    const id = crypto.randomUUID();
    this.stormSent = stormDamageMap(current);
    this.stormProgressSentAt = now;
    this.stormFlight = { id, acked: false, paid: paid + (this.stormFlight?.paid ?? 0) };
    this.socket.emit("command", { id, command: { type: "stormDamage", changes } });
  }

  private stormProgressSentAt = 0;

  private restoreHuntingProgress(): void {
    const key = this.activeCityId || "default";
    this.huntingStore.resetForCity(key);
    this.huntingStore.loadFromSave(this.city.progress?.hunting);
  }

  private receiveHuntCoop(payload: unknown): void {
    const msg = cleanHuntingCoopMessage(payload);
    if (!msg) return;
    const who = typeof (payload as { name?: unknown } | null)?.name === "string"
      ? (payload as { name: string }).name
      : "Mitspieler";
    if (msg.op === "kill" && msg.kind) {
      this.huntingSim.applyRemoteKill(msg.kind, msg.x, msg.z);
      if (this.huntActive && msg.kind in HUNTING_SPECIES_BY_KIND) {
        const sp = HUNTING_SPECIES_BY_KIND[msg.kind as HuntingAnimalKind];
        this.huntingUi.showAlert(who + " hat " + sp.name + " erlegt!", 2400);
      }
    } else if (msg.op === "spook") {
      this.huntingSim.applyRemoteSpook(msg.x, msg.z, msg.radius);
    } else if (msg.op === "lure") {
      this.huntingSim.applyRemoteLure(msg.x, msg.z, msg.radius);
    }
  }

  private receiveStormDamage(): void {
    if (this.stormNetLoading || !this.cityReady) {
      this.restoreStormDamage();
      this.restoreHuntingProgress();
      return;
    }
    const incoming = this.city.progress?.stormDamage ?? [];
    if (this.stormFlight && this.stormFlight.acked) this.stormFlight = null;
    if (this.stormFlight) {
      // This state may predate our change. Keep the local repair payment until the server confirms it.
      this.city.funds -= this.stormFlight.paid + this.stormUnsentPayment();
      return;
    }
    if (incoming.length === 0 && this.stormSent.size === 0) {
      if (this.stormDamage.count() > 0) this.city.funds -= this.stormUnsentPayment();
      storeStormDamage(this.city, this.stormDamage);
      return;
    }
    const unsent = this.stormUnsentPayment();
    this.city.funds -= unsent;
    const local = this.stormDamage.list();
    let same = true;
    let count = 0;
    for (const d of incoming) {
      count += 1;
      if (!sameStormDamage(this.stormSent.get(d.cell), d)) { same = false; break; }
    }
    if (count !== this.stormSent.size) same = false;
    if (!same) {
      const merged = mergeStormDamage(this.stormSent, local, incoming);
      this.stormDamage.hydrate(merged);
      this.stormSent = stormDamageMap(incoming);
      this.stormSaveDirty = true;
    }
    storeStormDamage(this.city, this.stormDamage);
  }

  private stormUnsentPayment(): number {
    let paid = 0;
    for (const d of this.stormDamage.list()) {
      const sent = this.stormSent.get(d.cell);
      if (d.paid && (!sent || sent.createdAt !== d.createdAt || !sent.paid)) paid += d.repairCost;
    }
    return paid;
  }

  private setPanMode(on: boolean): void {
    this.panMode = on;
    this.hud.setPanMode(on);
    if (on) {
      if (this.orbitMode) {
        this.orbitMode = false;
        this.hud.setOrbitMode(false);
      }
      this.cancelStroke(false);
      this.hideBuildCursor();
    }
    this.refreshHint();
  }

  private setQuality(preset: GfxPreset): void {
    saveGfxPreset(preset);
    this.view.setQuality(preset);
    this.hud.setQuality(preset);
    this.paintVignette();
    this.resize();
    this.publish();
  }

  private paintVignette(): void {
    document.body.dataset.vignette = this.view.gfxLevel().vignette ? "on" : "off";
  }

  private bootLookPreview(): void {
    const params = new URLSearchParams(location.search);
    if (params.get("preview") !== "look") return;
    const hour = Number(params.get("hour") ?? 7);
    const gfx = params.get("gfx");
    if (gfx === "auto" || gfx === "high" || gfx === "medium" || gfx === "low") this.setQuality(gfx);
    if (params.get("hud") === "0") document.body.dataset.look = "shot";
    this.hud.showNameGate(false);
    this.hud.setLobby(false);
    this.joinIntent = null;
    this.leaveSocket();
    this.clearLevel();
    this.mode = "single";
    this.playing = true;
    this.activeCityId = "look";
    this.resetUiForCityChange();
    this.hud.setJoined(false);
    this.hud.setMode("Vorschau");
    this.hud.setLobbyBackVisible(false);
    this.beginSession(false);
    const showcase = buildLookCity(Number.isFinite(hour) ? hour : 7);
    this.adoptCity(packCells(showcase.city), buildMeta(showcase.city));
    this.city.gen = showcase.city.gen ? { ...showcase.city.gen } : undefined;
    this.city.tick = hourToTick(Number.isFinite(hour) ? hour : 7);
    refreshUtilities(this.city);
    const weather = params.get("weather");
    this.view.setWeatherOverride(weather === "rain" || weather === "cloud" ? weather : "clear");
    this.view.setDecorations(false);
    this.overlays.zones = false;
    this.hud.setOverlays(this.overlays);
    this.rememberWorker(params.get("run") === "1");
    (window as unknown as { __citylineView?: unknown }).__citylineView = this.view;
    this.setTool("inspect");
    this.camera.resetOverview();
    this.camera.lookAt(showcase.focusX, showcase.focusZ);
    this.camera.azimuth = 0.58;
    this.camera.polar = 1.02;
    this.camera.lookLift = 10;
    this.camera.setDistance(246);
    this.publish();
  }

  private setOrbitMode(on: boolean): void {
    this.orbitMode = on;
    this.hud.setOrbitMode(on);
    if (on) {
      if (this.panMode) {
        this.panMode = false;
        this.hud.setPanMode(false);
      }
      this.cancelStroke(false);
    } else {
      this.hideBuildCursor();
    }
    this.refreshHint();
  }

  /** Handy: one button cycles Zonen → Strom → Wasser → Stimmung → Dienste → Logistik → aus. */
  private cycleOverlay(): void {
    const order = ["zones", "power", "water", "mood", "services", "logistics", "contour", "wind", "surf", "traffic", "off"] as const;
    const current =
      this.overlays.traffic
        ? "traffic"
        : this.overlays.surf
        ? "surf"
        : this.overlays.wind
        ? "wind"
        : this.overlays.contour
        ? "contour"
        : this.overlays.mood
        ? "mood"
        : this.overlays.services
          ? "services"
          : this.overlays.logistics
            ? "logistics"
            : this.overlays.power
              ? "power"
              : this.overlays.water
                ? "water"
                : this.overlays.zones
                  ? "zones"
                  : "off";
    const next = order[(order.indexOf(current) + 1) % order.length]!;
    this.selectOverlay(next);
    return;
  }

  private selectOverlay(next: "off" | "zones" | "power" | "water" | "mood" | "services" | "logistics" | "contour" | "wind" | "surf" | "traffic"): void {
    this.overlays = {
      zones: next === "zones",
      power: next === "power",
      water: next === "water",
      mood: next === "mood",
      services: next === "services",
      logistics: next === "logistics",
      contour: next === "contour",
      wind: next === "wind",
      surf: next === "surf",
      traffic: next === "traffic",
    };
    saveOverlays(this.overlays);
    this.hud.setOverlays(this.overlays);
    this.publish();
    const labels = {
      off: "Keine Overlays",
      zones: "Zonen",
      power: "Stromnetz",
      water: "Wassernetz",
      mood: "Stimmung",
      services: "Dienst-Abdeckung",
      logistics: "Logistik & Lieferketten",
      contour: "Höhenlinien (Taste G)",
      wind: "Wind",
      surf: "Wellen und Swell",
      traffic: "Verkehr: grün frei, rot Stau",
    } as const;
    this.flash(labels[next]);
  }

  private cursorAway = 0;

  private hideBuildCursor(): void {
    if (this.buildCursorOn) {
      this.buildCursorOn = false;
      this.hud.setBuildCursor(null);
    }
    if (!this.building) this.clearPreview();
  }

  private paintBuildCursor(clientX: number, clientY: number): void {
    if (this.orbitMode) {
      this.buildCursorOn = true;
      this.hud.setBuildCursor({
        x: clientX,
        y: clientY,
        label: "Drehen",
        hint: "Ziehen zum Orbit",
        kind: "orbit",
      });
      return;
    }
    if (this.tool === "inspect" || this.panMode) {
      this.hideBuildCursor();
      return;
    }
    this.buildCursorOn = true;
    const hint = this.cursorHint();
    this.hud.setBuildCursor({
      x: clientX,
      y: clientY,
      label: this.cursorLabel(),
      turns: this.turnsInHand,
      hint,
      kind: this.erasing ? "erase" : this.tool === "line" ? "line" : this.tool === "pipe" ? "pipe" : "build",
    });
  }

  private cursorLabel(): string {
    if (this.erasing) return "Leitung abreißen";
    if (this.tool === "line" || this.tool === "pipe") {
      const cell = this.hoverCell;
      const index = cell ? cellIndex(this.city, cell.x, cell.y) : -1;
      const cells = this.stroke.length > 0 ? this.stroke : index >= 0 ? [index] : [];
      let n = 0;
      for (const item of cells) {
        if (this.isExistingLink(item)) continue;
        if (this.canUse(item)) n += 1;
      }
      const cost = n * this.cost();
      return `${this.toolLabel()} · ${cost.toLocaleString("de-DE")} €`;
    }
    if (this.roadTool) {
      const priced = this.strokePrice(this.strokeCells());
      if (priced.n > 0) {
        const tag = priced.bridges > 0 && priced.roads > 0 ? `${this.toolLabel()} + Brücke` : priced.bridges > 0 ? "Brücke" : this.toolLabel();
        return `${tag} · ${priced.cost.toLocaleString("de-DE")} €`;
      }
    }
    return this.toolLabel();
  }

  private cursorHint(): string {
    if (this.fenceDraft || this.tool.startsWith("fence_")) return this.fenceHint();
    if (this.erasing) return "Leitung abreißen";
    const cell = this.hoverCell;
    const index = cell ? cellIndex(this.city, cell.x, cell.y) : -1;
    if (this.tool === "line" || this.tool === "pipe") {
      const cells = this.stroke.length > 0 ? this.stroke : index >= 0 ? [index] : [];
      let n = 0;
      for (const item of cells) {
        if (this.isExistingLink(item)) continue;
        if (this.canUse(item)) n += 1;
      }
      if (n === 0) return "Vom Kraftwerk oder Wasserwerk zum Haus ziehen";
      return `${n} Feld${n === 1 ? "" : "er"} · trägt Strom und Wasser`;
    }
    if (index >= 0 && BUILDINGS[this.tool as keyof typeof BUILDINGS]) {
      const reason = placeBlockReason(this.city, index, "build");
      if (reason) return reason;
      const miss = supplyMissingHint(this.city, index, BUILDINGS[this.tool as keyof typeof BUILDINGS].zone);
      if (miss) return miss;
      return `${this.cost().toLocaleString("de-DE")} € · versorgt`;
    }
    if (index >= 0 && this.tool === "harbor") {
      return placeBlockReason(this.city, index, "service", { kind: ServiceKind.Harbor }) ?? `${COST.harbor.toLocaleString("de-DE")} €`;
    }
    const kind = SERVICES[this.tool];
    if (index >= 0 && kind) {
      const reason = placeBlockReason(this.city, index, "service", { kind });
      if (reason) return reason;
    }
    if (this.stroke.length > 0) {
      const priced = this.strokePrice(this.stroke);
      if (priced.cost > 0) {
        const count = `${priced.n} Feld${priced.n === 1 ? "" : "er"} · ${priced.cost.toLocaleString("de-DE")} €`;
        if (this.roadTool && priced.bridges > 0) {
          return `${count} (${priced.roads} Straße, ${priced.bridges} Brücke)`;
        }
        return count;
      }
    }
    return matchMedia("(pointer: coarse)").matches ? (this.terraformModeOf(this.tool) ? "Ziehen formt" : "Ziehen baut") : "Doppelklick beendet";
  }

  private refreshHint(): void {
    const compact = isCompactHud();
    const camera = this.orbitMode
      ? compact
        ? "Ziehen dreht die Kamera. Zwei Finger zoomen. Nochmal Drehen beendet den Modus."
        : "Ziehen dreht die Kamera um die Karte. Nochmal Drehen beendet den Modus. Mausrad zoomt, WASD fährt."
      : this.panMode
        ? compact
          ? "Ziehen verschiebt die Karte. Zwei Finger zoomen. Nochmal Verschieben beendet den Modus. Doppeltipp auf Gebäude zoomt nah ran."
          : "Ziehen verschiebt die Karte ohne zu drehen. Nochmal Verschieben beendet den Modus. Doppelklick auf Gebäude zoomt nah ran."
        : compact
          ? this.tool === "inspect"
            ? "Ein Finger tippt. Ziehen mit der Lupe verschiebt, zwei Finger zoomen. Doppeltipp auf Gebäude zoomt nah ran. Lange auf eine Straße drücken: Zu Fuß."
            : ""
          : this.tool === "inspect"
            ? "Doppelklick auf Gebäude zoomt nah ran. Rechte Taste oder Drehen schaut um, Verschieben schiebt, Mausrad zoomt, Q/E dreht, WASD fährt."
            : "";
    this.hud.setHint(`${HINTS[this.tool] ?? "Werkzeug gewählt."}${camera ? ` ${camera}` : ""}`);
  }

  private bindInput(): void {
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    // The editors for lifts, cable parks and the like keep a finger to themselves when it holds a point or taps: two
    // fingers still zoom, so every finger is counted before them and forgotten after them
    window.addEventListener("pointerdown", (event) => {
      if (this.laying && event.target === this.canvas && !this.isNearDockUi(event.clientX, event.clientY, event.pointerType !== "mouse"))
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }, true);
    for (const kind of ["pointerup", "pointercancel"] as const) window.addEventListener(kind, (event) => {
      if (this.pointers.has(event.pointerId)) window.setTimeout(() => this.forgetFinger(event.pointerId));
    }, true);
    this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
    window.addEventListener("pointerup", (event) => this.onPointerUp(event));
    window.addEventListener("pointercancel", (event) => this.onPointerUp(event));
    this.canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      this.camera.wheel(event.deltaY, event.clientX, event.clientY, rect);
    }, { passive: false });
    this.canvas.addEventListener("pointerdown", (event) => {
      unlockAudio();
      if (document.activeElement !== this.canvas) this.canvas.focus({ preventScroll: true });
      this.paintBuildCursor(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointerleave", () => {
      if (!this.building) this.hideBuildCursor();
    });
    window.addEventListener("pointerdown", () => unlockAudio(), { once: true });
    window.addEventListener("keydown", (event) => this.onKey(event, true));
    window.addEventListener("keyup", (event) => this.onKey(event, false));
  }

  /** Only where the magnifier is on the screen and nothing is being typed. */
  private searchFits(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return false;
    return !this.searchBox.open && !!document.querySelector<HTMLElement>("#open-search")?.checkVisibility() && this.playing && !document.querySelector("dialog[open]");
  }

  /** City palette / Auftragstafel / Leitung must not steal I J K L while a ride is on. */
  private cityShortcutBlocked(): boolean {
    return this.waterRide.active || this.surfRide.active || this.wakeboardRide.active || this.snowboardRide.active
      || this.skateRide.active || this.landOn || this.trainRide.active || this.pitbikeRide.active || this.excavatorRide.active;
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    // Ctrl+F or / opens the own search instead of the one of the browser
    if (down && !event.repeat && (((event.ctrlKey || event.metaKey) && event.code === "KeyF") || event.key === "/") && this.searchFits(event)) {
      event.preventDefault();
      return this.searchBox.show();
    }
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (this.balloon.active || this.plane.active || this.mineScene?.active || this.seaworld?.active || this.voyage?.active || this.homeView?.active || this.dive?.active || this.parkView.isOpen) return;
    if (down && event.code === "KeyM" && !event.repeat && !event.ctrlKey && !event.metaKey && this.miniMap.active) return this.miniMap.open();
    if (down && event.code === "KeyZ" && (event.ctrlKey || event.metaKey) && !this.walk.active && this.lastUndo) {
      event.preventDefault();
      if (!event.repeat) this.performUndo();
      return;
    }
    if (down && !event.ctrlKey && !event.metaKey && !event.altKey && !this.cityShortcutBlocked()) {
      // Categories 1–6 (slim menu); R T Z U I O picks from the open palette. Also while Zu Fuß.
      const digit = /^Digit([0-9])$/.exec(event.code)?.[1];
      if (digit === "0") {
        this.setTool("inspect");
        return;
      }
      if (digit && Number(digit) >= 1 && Number(digit) <= 6) {
        this.hud.setMenuOpen(true);
        this.hud.selectBuildCategory(Number(digit) - 1);
        return;
      }
      if ((event.code === "KeyR" || event.key === "r" || event.key === "R") && (this.cityPlacement.hasPending || this.pierDraft)) {
        event.preventDefault();
        this.rotateCityPreview();
        return;
      }
      // Before the first click: the object at the mouse pointer turns, and the click keeps it
      if (event.code === "KeyR" && this.turnsInHand) {
        event.preventDefault();
        this.buildTurn = (this.buildTurn + 1) & 3;
        this.funparkTurn = (this.funparkTurn + 15) % 360;
        playSfx("click");
        this.refreshPreview();
        return;
      }
      if (event.code === "Enter" && (this.cityPlacement.hasPending || this.pierDraft)) {
        event.preventDefault();
        this.commitCityConfirm();
        return;
      }
      if ((event.code === "KeyR" || event.key === "r" || event.key === "R") && this.tool === "inspect" && this.focus === "cell" && this.selected >= 0 && canRotateCityCell(this.city, this.selected)) {
        event.preventDefault();
        this.rotateInspectedBuilding();
        return;
      }
      if (this.walk.active && pierDeckY(this.city, this.walk.x, this.walk.z) !== null) {
        if (event.code === "KeyB") {
          event.preventDefault();
          this.togglePierBoard();
          return;
        }
        if (event.code === "KeyC" && this.walk.carryingBoard) {
          event.preventDefault();
          this.triggerPierCaveman();
          return;
        }
      }
      // On foot the round buttons have keys: the mouse is busy looking around
      if (this.walkKey(event)) return;
      const picked = event.key.length === 1 ? this.hud.paletteTool(event.key) : null;
      if (picked) {
        event.preventDefault();
        this.setTool(picked);
        return;
      }
      if (event.key === "l" || event.key === "L") {
        this.setTool("line");
        return;
      }
      if (event.key === "p" || event.key === "P") {
        // 0.135: one combined utility line for power and water.
        this.setTool("line");
        return;
      }
      if (event.key === "j" || event.key === "J") {
        if (this.walk.active) return;
        this.orders.toggle();
        return;
      }
      if (event.key === "g" || event.key === "G") {
        if (this.walk.active || this.snowboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.skateRide.active) return;
        event.preventDefault();
        this.selectOverlay(this.overlays.contour ? "off" : "contour");
        return;
      }
    }
    if (this.balloon.active || this.plane.active) return;
    if (this.fishingMode.active && event.code === "Space") {
      event.preventDefault();
      if (down && !event.repeat) this.fishingMode.tapReel();
      this.fishingMode.setReelHeld(down);
      return;
    }
    if (down && event.code === "Escape") {
      if (this.fishingUi.modalOpen) {
        this.fishingUi.closeModal();
        return;
      }
      if (this.fishingMode.active) {
        this.exitFishing();
        return;
      }
      if (this.cityPlacement.hasPending || this.pierDraft) {
        this.cancelCityConfirm();
        return;
      }
      if (this.searchBox.open) {
        this.searchBox.hide();
        return;
      }
      if (this.wheel.open) {
        this.wheel.hide();
        return;
      }
      if (this.walkStart.open) {
        this.cancelWalkStart();
        return;
      }
      if (this.cityFb.isOpen) {
        this.cityFb.toggle(false);
        this.familyDir.toggle(false);
        return;
      }
      if (this.wildlifeCard.isOpen) {
        this.wildlifeCard.hide();
        return;
      }
      if (this.seaPanel.isBookOpen) {
        this.seaPanel.bookOpen = false;
        return;
      }
      if (this.seaPanel.open) {
        this.seaPanel.hide();
        return;
      }
      if (this.orders.isOpen()) {
        this.orders.toggle(false);
        return;
      }
      if (this.hud.closeOverlays()) return;
      if (this.building) this.cancelStroke(true);
      else {
        this.focus = null;
        this.hud.hideInspect();
        this.setTool("inspect");
      }
      return;
    }
    if (event.code === "KeyF" && !event.repeat && (this.parked.press(event.code) || this.boatVisit.press(event.code))) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(event.code)) {
      if (this.walk.active || this.balloon.active) return;
      event.preventDefault();
      if (down && (event.code === "KeyQ" || event.code === "KeyE") && !event.repeat) {
        this.camera.nudgeRotate(event.code);
      }
      this.camera.setKey(event.code, down);
    }
  }

  /** 0.196: Shield taps landing on or right at the edge of the bottom dock controls from bleeding into 3D picks. */
  /** 0.199.1: true when the pointer release lands on any HUD/UI element instead of the 3D canvas. */
  private pointerEndedOnUi(event: PointerEvent): boolean {
    const target = event.target;
    if (target instanceof Element && target !== this.canvas && !this.canvas.contains(target)) return true;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (hit && hit !== this.canvas && !this.canvas.contains(hit)) return true;
    return this.isNearDockUi(event.clientX, event.clientY, event.pointerType !== "mouse");
  }

  private isNearDockUi(clientX: number, clientY: number, isTouch: boolean): boolean {
    const pad = isTouch ? 6 : 2;
    const controls = document.querySelector("#dock .dock-controls") as HTMLElement | null;
    if (controls && controls.offsetParent !== null) {
      const r = controls.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad) {
        return true;
      }
    }
    return false;
  }

  private onPointerDown(event: PointerEvent): void {
    if (document.body.dataset.lobby === "open") return;
    if (this.fishingMode.active || this.pierWheel?.active || this.balloon.active || this.excavatorRide.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active) return;
    if (this.isNearDockUi(event.clientX, event.clientY, event.pointerType !== "mouse")) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size >= 2) this.tapDownAt = null;
    else {
      this.tapDownAt = { x: event.clientX, y: event.clientY, id: event.pointerId };
      this.tapMovedFar = false;
    }
    if (this.pointers.size >= 2) {
      this.clearWalkHold();
      if (this.cityMove) this.cityMoveEnd(false);
      if (this.liftDrag) this.endLiftDrag();
      if (this.fenceDraft) this.endFence(false);
      if (this.pierDraft?.dragging) {
        // The first finger was part of the pinch: the pier stays as it was before
        cancelAnimationFrame(this.pierDragFrame);
        this.pierDragFrame = 0;
        this.pierDraft = this.pierBefore;
        this.view.piers.setPreview(this.pierDraft?.plan.pieces ?? null, this.pierDraft?.plan.ok ?? true);
        if (this.pierDraft) this.renderCityConfirmBar();
        else this.cityConfirmBar?.hide();
      }
      this.cancelStroke(false);
      this.camera.end();
      this.pinched = true;
      // New baseline from the current finger pose (also when a third finger lands).
      this.twoFinger.reset();
      this.twoFinger.update(this.pinchPoints());
      this.canvas.setPointerCapture(event.pointerId);
      return;
    }
    this.rightDownAt = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
    if (event.button === 2 && (this.tool === "line" || this.tool === "pipe") && !this.panMode && !this.orbitMode) {
      this.canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (this.tool === "pier" && event.button === 0 && !this.panMode && !this.orbitMode) {
      const pt = this.pickWorldPoint(event.clientX, event.clientY);
      if (pt) {
        const plan = planPier(this.city, pt.x, pt.z, pt.x, pt.z);
        this.pierBefore = this.pierDraft && !this.pierDraft.dragging ? this.pierDraft : null;
        this.pierDraft = { startX: pt.x, startZ: pt.z, endX: pt.x, endZ: pt.z, heightC: this.pierHeightC, plan: planPier(this.city, pt.x, pt.z, pt.x, pt.z, undefined, this.pierHeightC), dragging: true, pointerId: event.pointerId };
        this.view.piers.setPreview(plan.pieces, plan.ok);
        this.renderCityConfirmBar();
        this.canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (this.tool === "bulldoze" && event.button === 0 && !this.panMode && !this.orbitMode) {
      const pt = this.pickWorldPoint(event.clientX, event.clientY);
      const grp = pt ? pierAt(this.city, pt.x, pt.z) : null;
      if (grp) {
        const res = this.applyLocal({ type: "street", gone: grp.pieces, fresh: [] }, true);
        if (res.ok) {
          playSfx("demolish");
          this.flash("Pier abgerissen.");
        }
        return;
      }
    }
    if (event.button === 0 && !this.panMode && !this.orbitMode && this.beginFence(event)) return;
    if (this.grabLiftStation(event)) return;
    if (
      this.camera.begin(
        event.button,
        event.clientX,
        event.clientY,
        this.panMode,
        this.orbitMode,
        event.pointerType !== "mouse",
      )
    ) {
      if (event.button === 0) {
        this.anchor = this.pick(event);
        this.armWalkHold(event, this.anchor);
        this.canvas.setPointerCapture(event.pointerId);
      }
      return;
    }
    if (event.button !== 0) return;
    const cell = this.pick(event);
    if (!cell) {
      if (this.tool === "inspect") {
        this.inspectDown = { x: event.clientX, y: event.clientY };
        this.armWalkHold(event, null);
        if (event.pointerType !== "mouse") this.canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (this.tool === "fill") this.flash(MAP_END);
      return;
    }
    this.anchor = cell;
    if (this.tool === "inspect") {
      this.inspectDown = { x: event.clientX, y: event.clientY };
      this.armWalkHold(event, cell);
      if (event.pointerType !== "mouse") this.canvas.setPointerCapture(event.pointerId);
      return;
    }
    const tfMode = this.terraformModeOf(this.tool);
    if (tfMode) {
      const pt = this.pickWorldPoint(event.clientX, event.clientY);
      if (pt) {
        if (!worldToCell(this.city, pt.x, pt.z)) this.flash(MAP_END);
        this.tfDragging = true;
        this.tfFlattenY = tfMode === "flatten" || tfMode === "ridge" ? sampleLiveTerrainHeight(this.city, pt.x, pt.z) : undefined;
        // Bäume/Häuser erst am Ende des Pinselstrichs neu setzen, nur die geänderten Terrain-Chunks sofort.
        this.view.holdTerrainObjects = true;
        this.applyTerraformAt(pt.x, pt.z, tfMode);
        this.tfLastAt = performance.now();
        this.view.setTerrainBrush(this.city, pt.x, pt.z, this.terraformRadius(), tfMode);
        this.canvas.setPointerCapture(event.pointerId);
      }
      return;
    }
    this.erasing = false;
    this.building = true;
    this.painted.clear();
    this.denied.clear();
    this.updateStroke(cell);
    this.canvas.setPointerCapture(event.pointerId);
  }

  /** A lifted finger that no other handler took back: without this the next pinch would reckon with it. */
  private forgetFinger(id: number): void {
    if (!this.pointers.delete(id)) return;
    if (this.pointers.size < 2) this.twoFinger.reset();
    if (this.pointers.size > 0) return;
    this.pinched = false;
    this.tapDownAt = null;
    this.inspectDown = null;
    this.clearWalkHold();
    this.camera.end();
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.fishingMode.active || this.pierWheel?.active || this.balloon.active || this.excavatorRide.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active) return;
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.cityMove) {
      if (this.cityMove.id === event.pointerId) this.cityMoveTo(event);
      return;
    }
    const tapSlop = event.pointerType === "touch" || event.pointerType === "pen" ? 20 : 12;
    if (this.tapDownAt && this.tapDownAt.id === event.pointerId && Math.hypot(event.clientX - this.tapDownAt.x, event.clientY - this.tapDownAt.y) >= tapSlop) this.tapMovedFar = true;
    if (
      this.rightDownAt &&
      (event.buttons & 2) !== 0 &&
      (this.tool === "line" || this.tool === "pipe") &&
      !this.erasing &&
      !this.building &&
      !this.panMode &&
      !this.orbitMode &&
      Math.hypot(event.clientX - this.rightDownAt.x, event.clientY - this.rightDownAt.y) >= 10
    ) {
      const cell = this.pick(event);
      if (cell) {
        this.erasing = true;
        this.building = true;
        this.anchor = cell;
        this.painted.clear();
        this.denied.clear();
        this.updateStroke(cell);
      }
      return;
    }
    if (this.pierDraft?.dragging && this.pierDraft.pointerId === event.pointerId) {
      this.queuePierDrag(event.clientX, event.clientY);
      return;
    }
    if (this.fenceDraft) {
      if (this.fenceDraft.id === event.pointerId) this.dragFence(event);
      return;
    }
    if (this.liftDrag) {
      if (this.liftDrag.id === event.pointerId) this.dragLiftStation(event);
      return;
    }
    if (this.twoFinger.active && this.pointers.size >= 2) {
      this.clearWalkHold();
      this.movePinch();
      return;
    }
    if (this.walkHoldId === event.pointerId) {
      const dx = event.clientX - this.walkHoldX;
      const dy = event.clientY - this.walkHoldY;
      if (Math.hypot(dx, dy) >= MAP_LONG_PRESS_SLOP) this.clearWalkHold();
    }
    if (
      this.inspectDown &&
      !this.camera.isDragging() &&
      !this.building &&
      event.pointerType !== "mouse" &&
      this.tool === "inspect"
    ) {
      const dx = event.clientX - this.inspectDown.x;
      const dy = event.clientY - this.inspectDown.y;
      if (Math.hypot(dx, dy) >= 12) {
        // Already past the 12px pan threshold — keep mouse-style arming so the first move applies.
        this.clearWalkHold();
        this.camera.begin(0, this.inspectDown.x, this.inspectDown.y, true, false, false);
        this.camera.move(event.clientX, event.clientY);
      }
    }
    this.camera.move(event.clientX, event.clientY);
    this.emitCursor(event);
    const tfMoving = this.tfDragging && !this.panMode && !this.orbitMode ? this.terraformModeOf(this.tool) : null;
    if (tfMoving) {
      this.brushTo(event.clientX, event.clientY, tfMoving);
      return;
    }
    const cell = this.pick(event);
    this.hoverCell = cell;
    if (this.tool.startsWith("fence_") && event.pointerType === "mouse") this.hoverFence(event);
    if (this.walkStart.open && cell) {
      const ok = cityWalkNear(this.city, cell.x, cell.y) !== null;
      this.view.setHover(this.city, ok ? cellIndex(this.city, cell.x, cell.y) : null, ok ? 0x7cd67c : 0xf3e2b0);
    } else {
      this.view.setHover(this.city, cell ? cellIndex(this.city, cell.x, cell.y) : null);
    }
    this.describe(cell);
    const tfHoverMode = this.terraformModeOf(this.tool);
    if (tfHoverMode && !this.panMode && !this.orbitMode) {
      const pt = this.pickWorldPoint(event.clientX, event.clientY);
      if (pt) {
        this.view.setTerrainBrush(this.city, pt.x, pt.z, this.terraformRadius(), tfHoverMode);
      } else {
        this.view.setTerrainBrush(null);
      }
      if (this.tfDragging) return;
    }
    if (this.building && cell) this.updateStroke(cell);
    else if (!this.building && cell && this.tool !== "inspect" && !this.panMode && !this.orbitMode && !this.cityPlacement.hasPending) {
      this.stroke = [cellIndex(this.city, cell.x, cell.y)];
      this.strokeComplete = true;
      this.refreshPreview();
    }
    this.paintBuildCursor(event.clientX, event.clientY);
    // A finger leaves nothing behind: the card would lie on what was just built
    window.clearTimeout(this.cursorAway);
    if (event.pointerType === "touch") this.cursorAway = window.setTimeout(() => this.pointers.size === 0 && this.hud.setBuildCursor(null), 1800);
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.fishingMode.active || this.pierWheel?.active || this.balloon.active || this.excavatorRide.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active) return;
    if (this.tfDragging) {
      this.tfDragging = false;
      this.tfFlattenY = undefined;
      this.view.holdTerrainObjects = false;
      const meta = buildMeta(this.city);
      if (this.mode === "single") this.rememberWorker(true, meta);
      this.publish(meta);
      this.pointers.delete(event.pointerId);
      this.tapDownAt = null;
      return;
    }
    if (this.pierDraft?.dragging && this.pierDraft.pointerId === event.pointerId) {
      if (this.pierDragFrame) {
        cancelAnimationFrame(this.pierDragFrame);
        this.pierDragFrame = 0;
      }
      this.pierDragPoint = { x: event.clientX, y: event.clientY };
      this.flushPierDrag();
      this.pierDraft.dragging = false;
      this.pointers.delete(event.pointerId);
      this.tapDownAt = null;
      this.renderCityConfirmBar();
      return;
    }
    if (this.fenceDraft && this.fenceDraft.id === event.pointerId) {
      this.pointers.delete(event.pointerId);
      this.tapDownAt = null;
      this.endFence(event.type === "pointerup" && !this.pinched);
      return;
    }
    if (this.liftDrag && this.liftDrag.id === event.pointerId) {
      this.pointers.delete(event.pointerId);
      this.tapDownAt = null;
      this.endLiftDrag();
      return;
    }
    if (this.cityMove && this.cityMove.id === event.pointerId) {
      this.pointers.delete(event.pointerId);
      this.tapDownAt = null;
      this.camera.end();
      this.anchor = null;
      if (event.type === "pointerup" && this.cityMove.to === this.cityMove.from) {
        // Held and let go on the spot: the wheel, as anywhere else
        const cell = cellCoords(this.city, this.cityMove.from);
        this.cityMoveEnd(false, true);
        this.openWheel(event.clientX, event.clientY, cell);
        return;
      }
      this.cityMoveEnd(event.type === "pointerup");
      return;
    }
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.twoFinger.reset();
    if (this.walkHoldId === event.pointerId) this.clearWalkHold();
    if (event.type === "pointercancel") {
      this.pinched = this.pointers.size >= 2;
      this.inspectDown = null;
      this.walkMenuArmed = false;
      this.camera.end();
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (this.pinched) {
      if (this.pointers.size === 0) this.pinched = false;
      this.inspectDown = null;
      this.walkMenuArmed = false;
      this.camera.end();
      this.cancelStroke(false);
      return;
    }
    const cameraDrag = this.camera.isDragging();
    // 0.139.2: judge this gesture only (see tapDownAt). A release without a map press is never a tap.
    const startedOnMap = !!this.tapDownAt && this.tapDownAt.id === event.pointerId;
    const dragged = this.tapMovedFar || !startedOnMap;
    // 0.199.1: a release that began or ended on HUD/UI (dock buttons, menus, panels) never picks or inspects.
    const releasedOnUi = this.pointerEndedOnUi(event);
    this.tapDownAt = null;
    this.camera.end();
    this.inspectDown = null;
    if (this.walkMenuArmed) {
      this.walkMenuArmed = false;
      this.cancelStroke(false);
      this.anchor = null;
      return;
    }
    if (!startedOnMap || releasedOnUi) {
      if (this.building) this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (cameraDrag && event.button === 0) {
      if (!dragged && (this.mateTap(event) || this.raceTap(event) || this.placeTap(event) || this.trainTap(event) || this.routeTap(event) || this.seaTap(event))) {
        this.anchor = null;
        return;
      }
      if (!dragged && (this.panMode || this.orbitMode)) {
        if (this.tryZoomToBuilding()) {
          this.anchor = null;
          return;
        }
      }
      this.cancelStroke(false);
      this.anchor = null;
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    if (event.button === 2) {
      const rdown = this.rightDownAt;
      this.rightDownAt = null;
      if (!this.erasing) {
        if (
          rdown &&
          Math.hypot(event.clientX - rdown.x, event.clientY - rdown.y) < 10 &&
          !this.walk.active &&
          !this.parkView.isOpen &&
          !this.walkStart.open &&
          !this.dive?.active &&
          !this.mineScene?.active &&
          !this.seaworld?.active && !this.voyage?.active && !this.homeView?.active &&
          !this.plane?.active &&
          !this.balloon?.active
        ) {
          if (this.cityPlacement.hasPending) {
            this.cancelCityConfirm();
          } else if (this.terraformModeOf(this.tool)) {
            this.openLandWheel(event.clientX, event.clientY);
          } else if (this.tool !== "inspect") {
            if (this.building) this.cancelStroke(true);
            this.setTool("inspect");
            this.hud.setMenuOpen(false);
            playSfx("click");
          } else if (document.body.dataset.menu === "open") {
            this.hud.setMenuOpen(false);
            playSfx("click");
          } else {
            this.openWheel(event.clientX, event.clientY, this.pick(event));
          }
        }
        return;
      }
    }
    // Taps in the skate park and run builders only mean their pieces and points
    if (this.laying) {
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (this.walkStart.open && event.button === 0) {
      if (!dragged) this.tryWalkStart(this.anchor ?? this.pick(event));
      this.anchor = null;
      return;
    }
    if (event.button === 0 && !dragged && (((this.tool === "inspect" || this.walk.active) && (this.mateTap(event) || this.raceTap(event) || this.placeTap(event) || this.trainTap(event) || this.routeTap(event))) || ((this.tool === "inspect" || this.seaPanel.selected >= 0) && this.seaTap(event)) || (this.tool === "inspect" && this.animalTap(event)))) {
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (event.button === 0 && !dragged && !this.walk.active && this.tool === "bulldoze" && this.wreckTap(event)) {
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (event.button === 0 && !dragged && !this.walk.active && this.tryPickBalloon(event)) {
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (event.button === 0 && !dragged && !this.walk.active && this.routeTap(event)) {
      this.cancelStroke(false);
      this.building = false;
      this.anchor = null;
      return;
    }
    if (this.tool === "inspect") {
      if (this.tryZoomToBuilding()) {
        this.pickInspect();
        this.anchor = null;
        return;
      }
      this.pickInspect();
      this.anchor = null;
      return;
    }
    if (!this.building) return;
    this.building = false;
    // 0.139.2: with a build tool still active, a tap on a research boat opens the boat instead of building.
    if (event.button === 0 && !dragged && this.boatUnderTap(event)) {
      this.cancelStroke(false);
      this.anchor = null;
      this.setTool("inspect");
      this.seaTap(event);
      return;
    }
    if (isCityConfirmTool(this.tool) && !(isSpread(SERVICES[this.tool]) && this.stroke.length > 1)) {
      const target = this.pick(event, "ground") ?? this.anchor;
      if (target) this.placeCityPreview(target);
      return;
    }
    const now = performance.now();
    if (now - this.lastBuildTap < 340) {
      this.lastBuildTap = 0;
      this.cancelStroke(false);
      this.setTool("inspect");
      this.flash("Baumodus beendet. Lupe ist aktiv.");
      return;
    }
    this.lastBuildTap = now;
    this.commit();
  }

  /** 0.183: Board a drifting hot-air balloon when tapped/clicked in the city sky. */
  private tryPickBalloon(event: PointerEvent): boolean {
    if (this.tool !== "inspect") return false;
    if (this.balloon.active || this.plane.active || this.walk.active || this.parkView.isOpen || this.dive?.active || this.mineScene?.active || this.seaworld?.active || this.voyage?.active || this.homeView?.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active) return false;
    const isTouch = event.pointerType === "touch" || isCompactHud();
    const picked = this.view.pickBalloon(this.camera.camera, event.clientX, event.clientY, isTouch);
    if (!picked) return false;
    this.enterBalloonRide(picked);
    return true;
  }

  private enterBalloonRide(balloon: AmbientBalloonInfo): void {
    this.exitSpecialModes({ closePark: true });
    this.clearWalkHold();
    this.wheel.hide();
    this.walkStart.hide();
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.seaPanel.hide();
    this.wildlifeCard.hide();
    this.focus = null;
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.balloon.enter(balloon, this.city, this.camera.azimuth);
  }

    /** Prefer buildings/services over cars when the cell under the pointer is occupied. */
  private pickInspect(): void {
    // A tap during a ride belongs to the ride, not to the house behind it
    if (this.balloon.active || this.plane.active || this.wakeboardRide.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active || this.pitbikeRide.active) return;
    if (this.view.pickNoticeBoard(this.camera.camera, this.pointer.x, this.pointer.y)) {
      playSfx("click");
      this.cityFb.toggle(true);
      return;
    }
    // 0.198: If the 3D ray directly hit a building volume, prefer that building over tiny actors behind it.
    const hit = this.lastPickHit;
    const fest = this.view.fests.pick(this.camera.camera, this.pointer.x, this.pointer.y);
    if (fest && !(hit?.kind === "building" && this.cellHasStructure(hit.index) && hit.t < fest.distance)) {
      playSfx("click");
      this.focus = null;
      this.hud.hideInspect();
      this.festCard.showFest(fest.fest);
      return;
    }
    if (hit && hit.kind === "building" && this.cellHasStructure(hit.index)) {
      this.showCell(hit.cell);
      return;
    }
    const aspect = (this.canvas.clientWidth || window.innerWidth) / Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const spot = this.city.progress?.street ? this.pickWorldPoint(this.pointer.x, this.pointer.y) : null;
    if (spot && streetPiecesOn(this.city, spot.x, spot.z).some((p) => Math.hypot(p.x - spot.x, p.z - spot.z) < 4 && overPiece(p, spot.x, spot.z))) {
      playSfx("click");
      this.buildStreet(null, spot);
      return;
    }
    const wild = this.view.pickWildAnimal(this.camera.camera, this.pointer.x, this.pointer.y, isCompactHud(), aspect);
    if (wild) {
      playSfx("click");
      this.focus = null;
      this.hud.hideInspect();
      this.view.setSelectedWildAnimal(wild.id);
      this.wildlifeCard.show(this.city, wild.id);
      return;
    }
    const truck = this.view.pickTruck(this.camera.camera, this.pointer.x, this.pointer.y, isCompactHud());
    if (truck) {
      playSfx("click");
      this.showTruck(truck);
      return;
    }
    const cell = hit ? hit.cell : this.anchor;
    const resident = this.view.pickResident(
      this.camera.camera,
      this.pointer.x,
      this.pointer.y,
      isCompactHud(),
      aspect,
    );
    if (resident) {
      playSfx("click");
      this.hud.showInspect({
        kind: "home",
        kicker: resident.child ? "Kind · Tagesrhythmus" : "Bewohner · Tagesrhythmus",
        title: resident.name,
        stats: [
          { icon: "people", label: "Aktivität", value: resident.activityLabel, tone: "good" },
          { icon: "home", label: "Zuhause", value: `Wohnhaus Stufe ${this.city.levels[resident.home]}` },
        ],
        families: [],
        hires: [],
        note: null,
        budget: null,
        gift: null,
      });
      return;
    }
    const car = this.view.pickCar(
      this.camera.camera,
      this.pointer.x,
      this.pointer.y,
      isCompactHud(),
      (this.canvas.clientWidth || window.innerWidth) / Math.max(1, this.canvas.clientHeight || window.innerHeight),
    );
    // 0.138: a tap on a parked car shows the car (and how full its Parkplatz is) instead of the lot below it.
    if (car && this.view.parkedCar(car.id)) {
      this.showCar(car);
      return;
    }
    if (cell) {
      const index = cellIndex(this.city, cell.x, cell.y);
      if (this.cellHasStructure(index)) {
        // 0.162: Laternen stehen auf Straßenzellen — ein Auto auf dieser Straße gewinnt gegen die Laterne,
        // sonst landet der Tipp auf dem „Feld darunter“ (Laternen-Infofenster) statt auf dem Auto.
        if (car && this.cellIsRoadLampOnly(index)) {
          this.showCar(car);
          return;
        }
        this.showCell(cell);
        return;
      }
    }
    if (car) this.showCar(car);
    else if (cell) this.showCell(cell);
  }

  private locateCityFeedback(target: { tile: number; label: string }): void {
    if (!Number.isFinite(target.tile) || target.tile < 0) return;
    const { x, y } = cellCoords(this.city, target.tile);
    const world = cellToWorld(this.city, x, y);
    playSfx("click");
    this.camera.focusNear(world.x, world.z);
    this.flash(target.label);
    if (isCompactHud()) this.cityFb.toggle(false);
        this.familyDir.toggle(false);
  }

  /** 0.162: road cell whose only structure is a street lamp (lamps sit on the verge of road cells). */
  /** 0.167: Trigger a city road accident for testing & focus the camera on it. */

  private cellIsRoadLampOnly(index: number): boolean {
    if (index < 0 || index >= this.city.levels.length) return false;
    return (
      isRoad(this.city, index) &&
      this.city.services[index] === ServiceKind.Lamp &&
      this.city.levels[index] === 0 &&
      this.city.zones[index] === Zone.None
    );
  }

  private cellHasStructure(index: number): boolean {
    if (index < 0 || index >= this.city.levels.length) return false;
    return (
      this.city.levels[index] > 0 ||
      this.city.services[index] !== ServiceKind.None ||
      this.city.zones[index] !== Zone.None
    );
  }

  /** Doppelklick/Doppeltipp auf Gebäude: Kamera nah heranzoomen. */
  private tryZoomToBuilding(): boolean {
    const cell = this.anchor;
    if (!cell) return false;
    const index = cellIndex(this.city, cell.x, cell.y);
    if (!this.cellHasStructure(index)) {
      this.lastLookTap = 0;
      this.lastLookCell = -1;
      return false;
    }
    const now = performance.now();
    if (now - this.lastLookTap < 340 && this.lastLookCell === index) {
      const world = cellToWorld(this.city, cell.x, cell.y);
      this.camera.focusNear(world.x, world.z);
      this.lastLookTap = 0;
      this.lastLookCell = -1;
      return true;
    }
    this.lastLookTap = now;
    this.lastLookCell = index;
    return false;
  }

  /** Handy: arm a long-press that opens the Zu Fuß context menu. */
  private armWalkHold(event: PointerEvent, cell: { x: number; y: number } | null): void {
    this.clearWalkHold();
    if (event.button !== 0) return;
    if (this.walk.active || this.parkView.isOpen || this.walkStart.open || this.laying) return;
    if (!(this.tool === "inspect" || this.panMode || this.orbitMode)) return;
    this.walkHoldId = event.pointerId;
    this.walkHoldX = event.clientX;
    this.walkHoldY = event.clientY;
    this.walkHoldCell = cell;
    this.walkHoldTimer = window.setTimeout(() => this.longPressMap(), MAP_LONG_PRESS_MS);
  }

  private clearWalkHold(): void {
    if (this.walkHoldTimer) window.clearTimeout(this.walkHoldTimer);
    this.walkHoldTimer = 0;
    this.walkHoldId = -1;
    this.walkHoldCell = null;
  }

  /** Long press landed: lift the building under the finger, or open the Zu Fuß menu. */
  private longPressMap(): void {
    const cell = this.walkHoldCell;
    const from = cell ? cellIndex(this.city, cell.x, cell.y) : -1;
    if (from < 0 || !movableCell(this.city, from)) {
      const { walkHoldX: x, walkHoldY: y, walkHoldId: finger } = this;
      this.clearWalkHold();
      this.walkMenuArmed = true;
      this.lastLookTap = 0;
      this.lastLookCell = -1;
      this.inspectDown = null;
      this.camera.end();
      try { navigator.vibrate?.(12); } catch { /* ignore */ }
      this.openWheel(x, y, cell, finger);
      return;
    }
    const id = this.walkHoldId;
    this.walkHoldTimer = 0;
    this.walkHoldId = -1;
    this.walkHoldCell = null;
    if (this.foreignLocks.has(from)) {
      this.flash("Daran baut gerade jemand anderes.");
      return;
    }
    this.lastLookTap = 0;
    this.lastLookCell = -1;
    this.inspectDown = null;
    this.camera.end();
    this.tapMovedFar = true;
    try {
      navigator.vibrate?.(18);
    } catch {
      /* ignore */
    }
    this.hud.hideInspect();
    this.focus = null;
    this.cityMove = { id, from, to: from };
    if (this.mode === "multi") this.socket?.emit("lock", { cells: [from] });
    this.view.setMoveGhost(this.city, from, -1, true);
    this.flash("Verschieben: halten und ziehen, loslassen setzt ab. Kostenlos.");
    playSfx("click");
  }

  private cityMoveHeight(index: number): number {
    const level = this.city.levels[index] ?? 0;
    return this.city.services[index] !== ServiceKind.None ? 6 : 3 + level * 2.5;
  }

  private cityMoveTo(event: PointerEvent): void {
    const move = this.cityMove;
    if (!move) return;
    const cell = this.pick(event);
    const to = cell ? cellIndex(this.city, cell.x, cell.y) : -1;
    if (to === move.to) return;
    move.to = to;
    const ok = to >= 0 && to !== move.from && !this.foreignLocks.has(to) && moveProblem(this.city, move.from, to) === null;
    this.view.setMoveGhost(this.city, move.from, to, ok, this.cityMoveHeight(move.from));
    this.view.setHover(this.city, to >= 0 ? to : null, ok ? 0x7cd67c : 0xe8604c);
  }

  private cityMoveEnd(commit: boolean, quiet = false): void {
    const move = this.cityMove;
    this.cityMove = null;
    if (!move) return;
    this.view.setMoveGhost(this.city, -1, -1, false);
    this.view.setHover(this.city, null);
    if (this.mode === "multi") this.socket?.emit("unlock");
    if (!commit || move.to < 0 || move.to === move.from) {
      if (!quiet) this.flash("Verschieben abgebrochen.");
      return;
    }
    if (this.foreignLocks.has(move.to)) {
      playSfx("reject");
      this.flash("Daran baut gerade jemand anderes.");
      return;
    }
    const result = this.applyLocal({ type: "move", from: move.from, to: move.to });
    if (result.ok) {
      playSfx("place");
      this.flash("Verschoben. Werte, Bewohner und Arbeitsplätze bleiben.");
    } else playSfx("reject");
  }

  /** What can be done at this place: on the water, on snow, on land. */
  /** An editor is open in which taps on the map set points or pieces. */
  private get laying(): boolean { return this.skateBuilder.active || this.runBuilder.active || this.liftBuilder.active || this.raceBuilder.active || this.trainBuilder.active || this.wakeBuilder.active || this.customRailBuilder.active || this.photo.active || this.reefCard.open; }

  private pickPierSpot(clientX: number, clientY: number): { x: number; z: number; deckY: number; yaw: number } | null {
    const groups = pierGroups(this.city);
    if (groups.length === 0) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera.camera);
    const heights = new Set<number>();
    for (const g of groups) {
      const ref = g.shoreSeg ?? g.end ?? g.pieces[0];
      if (ref) heights.add(pierPieceDeckY(ref));
    }
    let best: { x: number; z: number; deckY: number; yaw: number; dist: number } | null = null;
    const hit = new THREE.Vector3();
    for (const h of heights) {
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit)) continue;
      const deck = pierDeckY(this.city, hit.x, hit.z);
      if (deck === null) continue;
      const dist = ray.ray.origin.distanceTo(hit);
      if (!best || dist < best.dist) {
        const grp = pierAt(this.city, hit.x, hit.z);
        const yaw = grp ? (grp.dir * Math.PI) / 4 + Math.PI : this.camera.azimuth;
        best = { x: hit.x, z: hit.z, deckY: deck, yaw, dist };
      }
    }
    return best ? { x: best.x, z: best.z, deckY: best.deckY, yaw: best.yaw } : null;
  }

  private openWheel(x: number, y: number, cell: { x: number; y: number } | null, finger?: number): void {
    if (this.laying) return;
    const pierHit = this.pickPierSpot(x, y);
    const water = this.pickWaterSpot(x, y);
    const pierDeckFallback = !pierHit && water ? pierDeckY(this.city, water.x, water.z) : null;
    const pier = pierHit ?? (pierDeckFallback !== null && water
      ? { x: water.x, z: water.z, deckY: pierDeckFallback, yaw: ((pierAt(this.city, water.x, water.z)?.dir ?? 0) * Math.PI) / 4 + Math.PI }
      : null);
    const at = pier ?? water ?? (cell ? cellToWorld(this.city, cell.x, cell.y) : null);
    if (!at) return;
    this.funFound();
    const waterForPier = pier ? (water ?? { x: pier.x, z: pier.z, depth: 4 }) : water;
    const { items, more } = waterForPier ? this.waterItems(waterForPier) : { items: this.landItems(cell!, at), more: [] };
    if (pier) {
      items.unshift({
        id: "walk",
        label: "Zu Fuß",
        image: "walk",
        note: "Auf dem Pier laufen",
        onPick: () => this.commitWalkStart(pier.x, pier.z, pier.yaw),
      });
      while (items.length > 6) more.unshift(items.pop()!);
    }
    const friends: WheelItem = { id: "friends", label: "Freunde", image: "friend", note: "Einladen, schreiben, hinspringen", onPick: () => this.setRosterOpen(true) };
    const signal: WheelItem = { id: "signal", label: "Signal", image: "signal", note: this.mode === "multi" ? "Alle sehen es" : "Feuerwerk", onPick: () => this.sendSignal(at.x, at.z) };
    const land: WheelItem = { id: "land", label: "Landschaft", image: "tf_land", note: "Alle Landschaftswerkzeuge", items: this.landTools() };
    if (water) more.unshift(...(this.guest ? [] : [{ id: "isles", label: "Inseln", image: "boat", note: "Zu anderen Inseln fahren", onPick: () => this.sailAway() }]), land);
    else items.push(land);
    // Eight fields at most with the signal and the rest, so pictures and names stay large
    while (items.length > 5) more.unshift(items.splice(items.at(-1) === land ? -2 : -1, 1)[0]!);
    items.push(signal, friends);
    more.push(
      { id: "race", label: "Rennen", image: "race", note: "Strecken und Duelle", onPick: () => this.races.show() },
      { id: "place", label: "Ort", image: "place", note: "Namen geben", onPick: () => {
        const road = cell && !water && this.city.roads[cellIndex(this.city, cell.x, cell.y)];
        this.placesCard.name({ x: at.x, z: at.z, kind: road ? 2 : 0 });
      } },
      { id: "calls", label: "Einsätze", image: "calls", note: "Löschen, retten, jagen", onPick: () => this.callCard.show() },
      ...(water ? [] : [{ id: "fest", label: "Feste", image: "fest", note: "Party, Konzert, Lagerfeuer", onPick: () => this.festCard.show(at.x, at.z) }]),
      { id: "tour", label: "Stadtrundfahrt", image: "tour", note: "Zurücklehnen und zuschauen", onPick: () => this.startTour() },
      { id: "photo", label: "Foto", image: "photo", note: "Mit Album", onPick: () => this.openPhoto() },
      { id: "search", label: "Suchen", image: "search", note: "Gebäude, Leute, alles", onPick: () => this.searchBox.show() },
    );
    items.push({ id: "more", label: "Mehr", image: "more", note: more.slice(0, 3).map((item) => item.label).join(", "), items: more });
    const snow = water || !cell ? 0 : snowUnder(this.city, at.x, at.z);
    const title = pier ? "Pier" : water ? (water.depth >= 12 ? "Tiefsee" : water.depth >= 6 ? "Meer" : "Flachwasser") : snow >= 0.15 ? "Schnee" : "Was jetzt?";
    this.wheel.show(x, y, {
      title,
      note: pier ? `Deck ${pier.deckY.toFixed(1).replace(".", ",")} m` : water ? `${Math.max(1, Math.round(water.depth))} m tief` : snow >= 0.15 ? formatSnowDepth(snow) : "",
      items,
      pointerId: finger,
      onClose: () => this.seaLayer.setPlan(-1, null),
    });
    playSfx("click");
  }

  /** What to drive from here. */
  private garage(at: { x: number; z: number; yaw: number }): WheelItem[] {
    const snow = snowUnder(this.city, at.x, at.z);
    return [
      { id: "skate", label: "Skateboard", image: "skate", note: "Hier losrollen", onPick: () => this.startSkating(at.x, at.z, at.yaw + Math.PI) },
      { id: "car", label: "Auto", image: "car", note: "Driften, Freunde mitnehmen", onPick: () => this.startLandRide("car", at) },
      { id: "bmx", label: "BMX", image: "bmx", note: "Rampen und Tricks", onPick: () => this.startLandRide("bmx", at) },
      { id: "pitbike", label: "Pitbike", image: "pitbike", note: "Gelände und Whips", onPick: () => this.startCityPitbike(at) },
      { id: "sled", label: "Schneemobil", image: "sled", note: "Freunde ziehen", off: snow >= 0.12 ? undefined : "Hier liegt kein Schnee", onPick: () => this.startLandRide("sled", at) },
    ];
  }

  private landItems(cell: { x: number; y: number }, at: { x: number; z: number }): WheelItem[] {
    const near = cityWalkNear(this.city, cell.x, cell.y, this.camera.azimuth);
    const start = near ?? cityStreetStart(this.city, at.x, at.z, 14);
    const off = start ? undefined : "Hier ist kein Platz";
    const items: WheelItem[] = [
      { id: "walk", label: "Zu Fuß", image: "walk", note: "Hier loslaufen", off, onPick: () => { if (start) this.commitWalkStart(start.x, start.z, start.yaw); } },
      { id: "drive", label: "Fahrzeuge", image: "car", note: "Auto, Skateboard, BMX", off, items: start ? this.garage(start) : [] },
    ];
    if (snowUnder(this.city, at.x, at.z) >= 0.15) {
      const ride = (ski: boolean) => (): void => {
        pickSort(ski);
        this.startSnowboarding(cellIndex(this.city, cell.x, cell.y), false, at);
      };
      items.splice(1, 0, { id: "snow", label: "Snowboard", image: "snow", note: "Hier abfahren", onPick: ride(false) }, { id: "ski", label: "Ski", image: "ski", note: "Hier abfahren", onPick: ride(true) });
    }
    const nearWater = pickNearestWaterForLand(this.city, at.x, at.z);
    if (nearWater) {
      items.push({
        id: "fish",
        label: "Angeln",
        image: "angeln",
        note: `${nearWater.origin.dist} m Wurf · ${nearWater.origin.fromLabel}`,
        onPick: () => this.offerFishing(nearWater.origin, nearWater.targetX, nearWater.targetZ, 3),
      });
    }
    return items;
  }

  private offerFishing(origin: FishingOrigin, targetX: number, targetZ: number, depth: number): void {
    this.pendingFishSpot = { origin, targetX, targetZ, depth };
    this.fishingUi.openBaitPicker(origin);
  }

  private startFishingCast(baitId: string): void {
    const spot = this.pendingFishSpot;
    if (!spot) return;
    if (!this.fishingMode.active) {
      this.exitSpecialModes({ closePark: true });
      this.hud.hideInspect();
      this.focus = null;
    }
    const habitat = waterHabitatAt(this.city, spot.targetX, spot.targetZ, spot.depth);
    const total = this.city.progress?.fishing?.total ?? 0;
    const avatar = this.ownAvatar() ?? defaultAvatarForSeed(this.myName());
    this.fishingMode.start({
      origin: spot.origin,
      targetX: spot.targetX,
      targetZ: spot.targetZ,
      habitat,
      baitId,
      totalCatches: total,
      avatar,
    });
  }

  private exitFishing(): void {
    this.fishingMode.exit();
    this.fishingUi.hideHud();
    this.fishingUi.closeModal();
  }

  private flyToFest(fest: Fest): void {
    if (!this.looksFromAbove) this.exitSpecialModes({ closePark: true });
    this.camera.focusNear(fest.x, fest.z, fest.kind === "fire" ? 40 : 62, 1);
  }

  /** In a contest every ride counts against the people of the city. */
  private rodeContest(values: Readonly<Record<string, number>>): void {
    const fest = bigFest(this.city);
    const score = fest && (fest.kind === "skate" || fest.kind === "surf") ? values[`${fest.kind}-points`] ?? 0 : 0;
    if (!fest || score <= 0) return;
    const rivals = contestRivals(fest);
    const place = rivals.filter((rival) => rival.score > score).length + 1;
    this.flash(place === 1 ? `Contest gewonnen! ${score.toLocaleString("de-DE")} Punkte, ${rivals[0]!.name} holt Platz 2.` : `Contest: Platz ${place} von ${rivals.length + 1} mit ${score.toLocaleString("de-DE")} Punkten. Vor dir: ${rivals[place - 2]!.name} mit ${rivals[place - 2]!.score.toLocaleString("de-DE")}.`);
    if (place === 1) playSfx("achievement");
  }

  /** What the own figure does on a board, bike or the water, as friends see it. Surf and wakeboard need their wave and boat. */
  private ridePose(): RidePose | null {
    if (this.races.riding) return null;
    if (this.skateRide.active) return this.skateRide.pose;
    if (this.snowboardRide.active) return this.snowboardRide.pose;
    if (this.pitbikeRide.active) return this.pitbikeRide.pose;
    if (this.waterRide.active) return this.waterRide.pose;
    if (this.landRide.active) return this.landRide.pose;
    return null;
  }

  private sportRide(): SurfRide | WakeboardRide | SkateRide | SnowboardRide | PitbikeRide | LandRide | WaterRide | null {
    if (this.races.riding) return null;
    if (this.surfRide.active) return this.surfRide;
    if (this.wakeboardRide.active) return this.wakeboardRide;
    if (this.skateRide.active) return this.skateRide;
    if (this.snowboardRide.active) return this.snowboardRide;
    if (this.pitbikeRide.active) return this.pitbikeRide;
    if (this.waterRide.active) return this.waterRide;
    if (this.landRide.active) return this.landRide;
    return null;
  }

  private sportPose(): RidePose | null {
    if (this.races.riding) return null;
    if (this.surfRide.active) return this.surfRide.pose;
    if (this.wakeboardRide.active) {
      const st = this.wakeboardRide.state;
      const p = this.wakePose;
      p.x = st.riderX; p.y = st.riderY; p.z = st.riderZ;
      p.speed = st.boatSpeedKmh / 3.6;
      p.airborne = st.airborne;
      p.trick = st.airborne || st.wipedOut ? (st.wipedOut ? "STURZ" : st.lastTrick || "Sprung") : "";
      return p;
    }
    return this.ridePose();
  }

  private recordedSport: unknown = null;

  private wireSlowRide(): void {
    if (this.slowWired) return;
    this.slowWired = true;
    const slow = this.slowRide;
    const replay = this.replay;
    slow.replaying = () => replay.active;
    slow.onReplay = () => replay.play();
    slow.resetReplay = () => { this.replayCameraReset = true; };
    slow.floor = (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y + Math.max(0, this.view.surfWaves.swellAt(x, z), this.view.surfWaves.liftAt(x, z)));
    replay.entered = () => {
      slow.rememberNormal(this.camera.camera);
      this.replayCameraReset = true;
    };
    replay.resetCamera = () => { this.replayCameraReset = true; };
    replay.camera = (camera, shown, _reset) => {
      if (this.replayCameraReset) {
        this.replayCameraReset = false;
        slow.startReplay(camera, shown.x, shown.y, shown.z, shown.yaw, ["kite", "sail", "car"].includes(this.sportPose()?.gear ?? ""));
      }
      slow.apply(camera, shown.x, shown.y, shown.z);
    };
    replay.left = () => {
      if (this.sportPose() && this.recordedSport === this.sportRide()) slow.hold(this.camera.camera);
      else slow.resetCamera();
    };
  }

  private stepReplay(dt: number): void {
    this.wireSlowRide();
    const ride = this.sportRide();
    const pose = this.sportPose();
    if (ride !== this.recordedSport) {
      if (this.replay.active) this.replay.end();
      this.replay.forget();
      this.recordedSport = ride;
    }
    if (!pose && this.replay.active) this.replay.end();

    // Record the rider as seen from outside, also when the player rides in first person
    ride?.outsideView(this.outsideVisibility);
    if (!this.replay.active) this.replay.record(pose, dt * this.slowRide.factor, ride?.replayModels);
    if (!this.replay.active) return;
    this.replay.step(dt, this.camera.camera);
  }

  /** While riding or walking: where the friends are that cannot be seen. */
  private stepArrows(): void {
    const mates: ArrowMate[] = [];
    const onTheWay = this.playing && (this.walk.active || this.ridePose() !== null || this.surfRide.active || this.wakeboardRide.active || this.excavatorRide.active);
    const free = !this.mateCam.active && !this.photo.active && !this.replay.active && !this.parkView.isOpen && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active && !this.homeView?.active && !this.fishingMode.active;
    this.miniMap.step(onTheWay && free);
    const goal = this.miniMap.goal;
    if (goal && onTheWay && free) {
      const me = this.walk.active ? this.walk : this.camera.target;
      if (Math.hypot(goal.x - me.x, goal.z - me.z) < 14) {
        this.miniMap.goal = null;
        this.flash("Ziel erreicht!");
        this.pass.did("goal");
        playSfx("goal");
      } else mates.push({ id: "ziel", name: "Ziel", color: "#d9482c", x: goal.x, y: Math.max(cityGroundY(this.city, goal.x, goal.z), SURF_WATER_Y) + 3, z: goal.z, pin: true });
    }
    if (this.mode === "multi" && this.playing && !this.looksFromAbove && !this.mateCam.active && !this.photo.active && !this.replay.active && !this.parkView.isOpen && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active && !this.homeView?.active) {
      for (const peer of this.peers) {
        if (peer.id === this.playerId) continue;
        const pos = this.view.peerFigures.watch(peer.id)?.pos;
        if (pos) mates.push({ id: peer.id, name: peer.name, color: `#${slotColor(peer.slot).toString(16).padStart(6, "0")}`, x: pos.x, y: pos.y, z: pos.z });
      }
    }
    const duty = this.duty.target ?? this.landRide.station;
    if (duty) mates.push({ id: `duty:${duty.name}`, name: duty.name, color: "#d9482c", x: duty.x, y: cityGroundY(this.city, duty.x, duty.z) + 3.4, z: duty.z, pin: true });
    this.mateArrows.update(mates, this.camera.camera, this.canvasSize?.width || this.canvas.clientWidth, this.tall);
  }

  /** Beside the friend on foot, or above them with the map. */
  private jumpToMate(id: string): void {
    const peer = this.peers.find((entry) => entry.id === id);
    if (!peer) return void this.flash("Die Person ist gerade nicht da.");
    const pos = this.view.peerFigures.watch(id)?.pos;
    const x = pos?.x ?? peer.lookX;
    const z = pos?.z ?? peer.lookZ;
    const beside = this.walk.active ? cityStreetStart(this.city, x, z, 14) : null;
    this.mateShown = null;
    this.setRosterOpen(false);
    if (beside) {
      this.exitSpecialModes();
      this.commitWalkStart(beside.x, beside.z, beside.yaw);
      return;
    }
    this.exitSpecialModes();
    this.camera.focusNear(x, z, pos ? 55 : 138);
  }

  // ---------------------------------------------------------------- photos and places

  private cityLabel(): string {
    const id = this.activeCityId;
    const isle = id ? parseIsle(id) : null;
    if (isle) return isleName(isle);
    return (id && (readyTown(id)?.name || loadCitySlot(id, localStorage)?.name || id)) || "Cityline";
  }

  private albumCity(): string | null { return this.playing && this.mode === "multi" && this.playKind !== "level" ? this.activeCityId : null; }

  /** The camera drives by itself; the next touch or key gives it back. */
  private startTour(): void {
    if (!this.looksFromAbove) this.exitSpecialModes({ closePark: true });
    if (this.tool !== "inspect") this.setTool("inspect");
    this.hud.hideInspect();
    this.focus = null;
    const { target, azimuth, distance, polar } = this.camera;
    if (!this.tour.start(this.city, { x: target.x, z: target.z, azimuth, distance, polar })) return void this.flash("Dafür braucht die Stadt erst eine Straße.");
    this.tourCover = showTourCover(() => this.endTour());
  }

  private endTour(): void {
    this.tour.stop();
    this.tourCover?.();
    this.tourCover = null;
  }

  private openPhoto(): void {
    if (this.tool !== "inspect" && !this.walk.active) this.setTool("inspect");
    this.hud.hideInspect();
    this.focus = null;
    this.photo.open();
  }

  private flyToPlace(place: Place): void {
    if (this.walk.active || this.camera.walking) this.exitSpecialModes();
    this.hud.hideInspect();
    this.focus = null;
    const [distance, polar, azimuth] = place.view ?? [place.kind === 1 ? 230 : 95, 0.72, undefined];
    this.camera.focusNear(place.x, place.z, distance, polar, 4, azimuth);
  }

  private placeTap(event: PointerEvent): boolean {
    if (this.laying || this.walk.active) return false;
    const place = this.placeSigns.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect());
    const home = place ? null : this.homeSigns.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect());
    if (home) {
      playSfx("click");
      this.showCell(cellCoords(this.city, home.id));
      return true;
    }
    if (!place) return false;
    playSfx("click");
    this.placesCard.name(place);
    return true;
  }

  /** Friends see a firework there and can fly to it. */
  private sendSignal(x: number, z: number): void {
    const now = performance.now();
    if (now - this.signalAt < 3000) {
      this.flash("Das letzte Signal leuchtet noch.");
      return;
    }
    this.signalAt = now;
    this.showSignal("me", x, z, this.hud.playerName() || "Du", this.mode === "multi" ? this.playerSlot : 0);
    if (this.mode === "multi") this.socket?.emit("peer", { k: "i", x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
  }

  // ---------------------------------------------------------------- races

  private makeRaces(): RaceDirector {
    const sounds = { count: "toggle", go: "goal", gate: "click", win: "achievement", lose: "lose", miss: "reject" } as const;
    return new RaceDirector({
      city: () => (this.playing && this.playKind !== "level" ? this.activeCityId : null),
      ask: (body) => (this.profileId ? this.cloud.race(this.profileId, body) : Promise.resolve(null)),
      friends: () => (this.mode === "multi" ? this.netPeers.filter((player) => !this.isSelfPlayer(player.id)).length : 0),
      tell: (message) => { if (this.mode === "multi") this.socket?.emit("peer", { k: "x", ...message }); },
      mount: (sport, x, z, yaw) => this.mountRace(sport, x, z, yaw),
      rider: () => this.raceRider(),
      look: () => {
        const e = this.camera.camera.matrixWorld.elements;
        return Math.atan2(-e[8]!, -e[10]!);
      },
      leave: () => this.exitSpecialModes(),
      starts: (list) => this.raceLayer.showStarts(list, (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y)),
      track: (points) => this.raceLayer.showTrack(points),
      aim: (gate) => this.raceLayer.aim(gate),
      ghost: (pose, sport, name) => {
        if (!pose) return this.view.removePeerFigure(GHOST_ID);
        const gear = ({ skate: "skate", bike: "pitbike", snow: undefined, jetski: "jetski", foot: "walk" } as const)[sport];
        const mate = this.peers.find((player) => player.name === name);
        this.view.setPeerFigure({ ...pose, playerId: GHOST_ID, name, pitch: 0, roll: 0, speed: 8, trick: "", grinding: false, airborne: false, lookSeed: 1, active: true, ...(gear ? { gear } : {}) }, mate ? this.lookOf(mate.id) : name === "Deine Bestzeit" ? this.ownAvatar() ?? null : defaultAvatarForSeed(name));
      },
      fly: (x, z) => {
        this.exitSpecialModes();
        this.camera.focusNear(x, z, 90, 0.8);
      },
      edit: (race) => this.editRace(race),
      earn: (kind, amount) => void wallet.earn(kind, amount),
      coins: () => wallet.coins,
      refreshCoins: () => wallet.flush(),
      second: () => {
        this.stickers.set("me", performance.now() + 5 * 60_000);
        if (this.mode === "multi") this.socket?.emit("peer", { k: "x", act: "second" });
      },
      say: (text) => this.flash(text),
      sound: (name) => playSfx(sounds[name]),
    });
  }

  private mountRace(sport: RaceSport, x: number, z: number, yaw: number): boolean {
    this.parkView.isOpen && this.parkView.close();
    this.exitSpecialModes({ closePark: true });
    this.closeAllPanels();
    // Friends start side by side
    const beside = this.besideFriends();
    const sx = x + Math.cos(yaw) * beside;
    const sz = z - Math.sin(yaw) * beside;
    if (sport === "skate") this.startSkating(sx, sz, yaw);
    // Pitbike and walking count their direction from the other side
    else if (sport === "bike") this.startCityPitbike({ x: sx, z: sz, yaw: yaw - Math.PI });
    else if (sport === "snow") this.startSnowboarding(-1, false, { x: sx, z: sz });
    else if (sport === "jetski") this.startWaterRide("jetski", { x, z }, yaw);
    else this.commitWalkStart(sx, sz, yaw + Math.PI);
    return this.raceRider()?.sport === sport;
  }

  private raceRider(): { x: number; y: number; z: number; yaw: number; sport: RaceSport; points: number } | null {
    const points = sportGoals.total;
    if (this.skateRide.active) return { ...this.skateRide.state, sport: "skate", points };
    if (this.snowboardRide.active) {
      const { x, y, z } = this.snowboardRide.state;
      return { x, y, z, yaw: this.snowboardRide.heading, sport: "snow", points };
    }
    const bike = this.pitbikeRide.active ? this.pitbikeRide.pose : null;
    if (bike) return { ...bike, sport: "bike", points };
    if (this.waterRide.active && this.waterRide.body.kind === "jetski") return { ...this.waterRide.pose, sport: "jetski", points };
    if (this.walk.active) return { x: this.walk.x, y: this.walk.y - WALK_EYE, z: this.walk.z, yaw: this.walk.move.yaw, sport: "foot", points: 0 };
    return null;
  }

  private editRace(race: Race | null): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    if (race) this.camera.lookAt(race.points[0]!, race.points[1]!);
    const spot = new THREE.Vector3();
    const high = (x: number, z: number): number => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y);
    const flat = (points: readonly number[]): RunPoints => Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2]!, points[i * 2 + 1]!, 0]).flat();
    this.raceBuilder.open(race, { name: `Strecke ${this.races.races.length + 1}`, sport: "skate" }, {
      canvas: this.canvas,
      pick: (x, y) => this.pickWorldPoint(x, y),
      fits: (sport, x, z) => {
        const at = worldToCell(this.city, x, z);
        if (!at) return false;
        const cell = cellIndex(this.city, at.x, at.y);
        if (sport === "jetski") return isWater(this.city, cell);
        if (isWater(this.city, cell) && !isRoad(this.city, cell)) return false;
        return sport === "snow" ? snowUnder(this.city, x, z) >= 0.15 : !cityBlocked(this.city, x, z, 0.5);
      },
      screen: (points) => {
        const rect = this.canvas.getBoundingClientRect();
        this.camera.camera.updateMatrixWorld();
        return Array.from({ length: points.length / 2 }, (_, i) => {
          spot.set(points[i * 2]!, high(points[i * 2]!, points[i * 2 + 1]!) + 1, points[i * 2 + 1]!).project(this.camera.camera);
          return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
        });
      },
      show: (points, chosen) => {
        this.raceLayer.showTrack(points);
        this.view.runEdit.show(this.city, points && points.length > 0 ? flat(points) : null, chosen, null, this.camera.camera, this.canvas.clientHeight, true);
      },
      save: async (track) => {
        const id = await this.races.save(race?.id ?? null, track);
        if (!id) return false;
        this.races.show(this.races.races.find((entry) => entry.id === id));
        return true;
      },
      close: () => undefined,
    });
  }

  private editTrain(id: number | null): void {
    const old = trainLines(this.city).find((line) => line.id === id) ?? null;
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    if (old) {
      const { x, z } = lineMiddle(old);
      this.camera.focusNear(x, z, 190, 1);
    }
    const spot = new THREE.Vector3();
    const high = (x: number, z: number): number => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y);
    const fresh = freeTrainId(trainLines(this.city));
    const before = (): TrainLine | undefined => trainLines(this.city).find((line) => line.id === old?.id);
    this.trainBuilder.open(old, old?.id ?? fresh, {
      canvas: this.canvas,
      pick: (x, y) => this.pickWorldPoint(x, y),
      screen: (points) => {
        const rect = this.canvas.getBoundingClientRect();
        this.camera.camera.updateMatrixWorld();
        return Array.from({ length: points.length / 3 }, (_, i) => {
          spot.set(points[i * 3]!, high(points[i * 3]!, points[i * 3 + 1]!) + 1, points[i * 3 + 1]!).project(this.camera.camera);
          return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
        });
      },
      problem: (line) => trainProblem(this.city, line),
      cost: (line) => trainChange(this.city, before(), line),
      funds: () => this.city.funds,
      stopFits: (x, z) => stopProblem(this.city, x, z) === null,
      preview: (line) => { this.view.trains.draft = line && trainProblem(this.city, line)?.text !== "Hier hört die Insel auf." ? line : null; },
      show: (points, chosen) => {
        const { runEdit } = this.view;
        if (!points?.length) return runEdit.show(this.city, null, chosen, null, this.camera.camera, this.canvas.clientHeight, true);
        const names = Array.from({ length: points.length / 3 }, (_, i) => (points[i * 3 + 2] ? "H" : String(i + 1)));
        const line = this.view.trains.draft;
        const path = line && line.points.length === points.length ? trainTrack(line).path : { x: [points[0]!], z: [points[1]!], yaw: [0] };
        runEdit.show(this.city, [...points], chosen, null, this.camera.camera, this.canvas.clientHeight, { names, path });
      },
      save: (line) => {
        // Meanwhile a friend may have built one with the same number
        const id = old?.id ?? freeTrainId(trainLines(this.city));
        if (!this.applyLocal({ type: "train", id, line: { ...line, id } }).ok) return false;
        this.view.trains.draft = null;
        playSound("buildMetal");
        this.trainCard.show(id);
        return true;
      },
      close: () => { this.view.trains.draft = null; },
    });
  }

  /** `undefined` = whatever lies closest, for an obstacle from the build menu. */
  private editCustomRail(existing: CustomRail | null, initialAnchor?: { x: number; z: number }): void {
    const list = this.city.progress?.customRails ?? [];
    if (!existing && list.length >= CUSTOM_RAILS_MAX) return this.flash("Mehr Custom Rails passen nicht in diese Stadt.");
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    const id = existing?.id ?? nextCustomRailId(list);
    const spot = new THREE.Vector3();
    this.customRailBuilder.open(existing, id, {
      canvas: this.canvas,
      pick: (x, y) => this.pickWorldPoint(x, y),
      snapAnchor: (x, z, h) => {
        const end = nearestPadEnd(this.city, x, z);
        if (!end) return { x, z, h };
        const deck = padDeckY(this.city, end.piece, (px, pz) => streetGround(this.city, px, pz));
        const base = railBaseY(this.city, end.x, end.z).y;
        return { x: end.x, z: end.z, h: Math.max(0.2, Math.round((deck - base) * 100) / 100) };
      },
      screen: (points) => {
        const rect = this.canvas.getBoundingClientRect();
        this.camera.camera.updateMatrixWorld();
        return points.map((pt) => {
          const base = railBaseY(this.city, pt.x, pt.z);
          spot.set(pt.x, base.y + pt.h, pt.z).project(this.camera.camera);
          return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
        });
      },
      draft: (rail, hideId, activeIdx) => {
        this.view.boatRoutes.customRails.draft(this.city, rail, hideId, activeIdx);
      },
      save: (rail) => {
        const key = existing?.id ?? nextCustomRailId(this.city.progress?.customRails ?? []);
        if (!this.applyLocal({ type: "customRail", id: key, rail: { ...rail, id: key } }).ok) {
          this.flash("Dieses Custom Rail geht so nicht.");
          return false;
        }
        playSfx("place");
        return true;
      },
      remove: (removeId) => {
        if (this.applyLocal({ type: "customRail", id: removeId, rail: null }).ok) playSfx("demolish");
      },
      onClose: () => {
        this.view.boatRoutes.customRails.draft(this.city, null, null, -1);
      },
    }, existing ? undefined : initialAnchor);
  }

  private editRoute(picked: BoatRoute | null | undefined, kind: WakeKind | null = null, cable: CableSetup | null = picked?.cable ?? null): void {
    if (this.wakeBuilder.active) return this.wakeBuilder.pickTool(kind);
    const list = this.city.progress?.routes ?? [];
    const { target } = this.camera;
    let old = picked ?? null;
    if (picked === undefined && kind) {
      const far = (route: BoatRoute): number => pathNear(routePath(route.points), target.x, target.z).dist;
      old = list.reduce<BoatRoute | null>((best, route) => (!best || far(route) < far(best) ? route : best), null);
    }
    if (!old && list.length >= ROUTES_MAX) return this.flash("Mehr Strecken passen nicht in diese Stadt.");
    const near = { x: target.x, z: target.z };
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    // The whole round above the buttons
    const frame = (points: readonly number[]): void => {
      const path = wayPath(points, !!cable);
      this.camera.frame(Array.from({ length: 12 }, (_, i) => new THREE.Vector3(path.x[Math.floor((i / 12) * path.x.length)], 0, path.z[Math.floor((i / 12) * path.x.length)])), { left: -0.86, right: 0.86, bottom: this.canvas.clientHeight < 600 ? -0.2 : -0.5, top: 0.76 }, 150);
    };
    if (old) frame(old.points);
    const spot = new THREE.Vector3();
    const id = old?.id ?? freeRouteId(list);
    const wet = (x: number, z: number, room: number): boolean => isSafeOpenWater(this.city, x, z, room);
    this.wakeBuilder.open(old, id, kind, {
      canvas: this.canvas,
      pick: (x, y) => this.pickWorldPoint(x, y),
      wet,
      funds: () => this.city.funds,
      suggest: (forCable) => {
        if (forCable) {
          for (const at of [near, undefined]) {
            const loop = findOpenWaterLoop(this.city, at ? -1 : this.city.services.indexOf(ServiceKind.Harbor), at);
            const [mx, mz] = [loop.reduce((sum, p) => sum + p.x / loop.length, 0), loop.reduce((sum, p) => sum + p.z / loop.length, 0)];
            for (const size of [0.95, 0.8, 0.65, 0.5]) {
              const points = [1, 5, 9, 13].flatMap((i) => [mx + (loop[i]!.x - mx) * size, mz + (loop[i]!.z - mz) * size]);
              if (routeProblem(points, [], wet, true)) continue;
              frame(points);
              return points;
            }
          }
          return null;
        }
        // Right here, else wherever there is room; tight bays give rounds too small for anything beside them
        const all = [near, undefined].map((at) => findOpenWaterLoop(this.city, at ? -1 : this.city.services.indexOf(ServiceKind.Harbor), at).filter((_, i) => i % 2 === 0).flatMap(({ x, z }) => [x, z])).filter((points) => !routeProblem(points, [], wet));
        const loop = all.find((points) => routePath(points).length > 240) ?? all[0];
        if (!loop) return null;
        frame(loop);
        return loop;
      },
      screen: (points) => {
        const rect = this.canvas.getBoundingClientRect();
        this.camera.camera.updateMatrixWorld();
        return Array.from({ length: points.length / 3 }, (_, i) => {
          spot.set(points[i * 3]!, SURF_WATER_Y + 1, points[i * 3 + 1]!).project(this.camera.camera);
          return spot.z > 1 ? null : { x: rect.left + (spot.x * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - spot.y * 0.5) * rect.height };
        });
      },
      show: () => undefined,
      draft: (draft) => {
        const { runEdit, boatRoutes } = this.view;
        boatRoutes.draft(id, draft);
        const path = draft && draft.points.length > 5 ? wayPath(draft.points, draft.cable) : { x: [], z: [], yaw: [] };
        runEdit.show(this.city, draft?.points.length ? draft.knobs : null, draft?.chosen ?? -1, null, this.camera.camera, this.canvas.clientHeight, { names: draft?.names ?? [], path });
      },
      save: (route) => {
        // Meanwhile a friend may have laid one with the same number
        const key = old?.id ?? freeRouteId(this.city.progress?.routes ?? []);
        if (!this.applyLocal({ type: "route", id: key, route: { ...route, id: key } }).ok) {
          this.flash("Diese Strecke geht so nicht.");
          return false;
        }
        playSfx("place");
        this.routeCard.show(key);
        return true;
      },
      close: () => undefined,
    }, cable);
  }

  /** Demolish tool on a free ramp, rail or custom rail: they stand on no cell, so the cells know nothing of them. */
  private wreckTap(event: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const mouse = event.pointerType === "mouse";
    const gone = (ok: boolean, text: string): true => {
      if (ok) {
        playSfx("demolish");
        this.flash(text);
      }
      return true;
    };
    const rail = this.view.boatRoutes.customRails.pick(this.camera.camera, event.clientX, event.clientY, rect, mouse ? 12 : 22);
    if (rail) return gone(this.applyLocal({ type: "customRail", id: rail.id, rail: null }).ok, "Rail abgerissen.");
    const street = (this.city.progress?.street ?? []).filter((p) => !isPierStreet(p.k));
    if (street.length === 0) return false;
    const spot = this.pickWorldPoint(event.clientX, event.clientY);
    const far = (p: SkatePiece): number => (spot ? Math.hypot(p.x - spot.x, p.z - spot.z) : 0);
    let hit = spot ? street.filter((p) => overPiece(p, spot.x, spot.z)).sort((a, b) => far(a) - far(b))[0] : undefined;
    if (!hit) {
      // Tapped on the upper part of a high ramp: the ground behind it is somewhere else
      const at = new THREE.Vector3();
      let best = mouse ? 14 : 24;
      for (const p of street) {
        at.set(p.x, streetY(this.city, p.x, p.z), p.z).project(this.camera.camera);
        if (at.z > 1) continue;
        const d = Math.hypot(rect.left + (at.x * 0.5 + 0.5) * rect.width - event.clientX, rect.top + (0.5 - at.y * 0.5) * rect.height - event.clientY);
        if (d < best) [best, hit] = [d, p];
      }
    }
    if (!hit) return false;
    return gone(this.applyLocal({ type: "street", gone: [hit], fresh: [] }).ok, `${SKATE_SHAPES[hit.k].name} abgerissen.`);
  }

  /** The start buoy or an obstacle was tapped. */
  private routeTap(event: PointerEvent): boolean {
    if (this.laying) return false;
    if (this.city.progress?.customRails?.length) {
      const pickedRail = this.view.boatRoutes.customRails.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect(), event.pointerType === "mouse" ? 18 : 28);
      if (pickedRail) {
        playSfx("click");
        this.hud.hideInspect();
        this.editCustomRail(pickedRail);
        return true;
      }
    }
    if (!this.city.progress?.routes?.length) return false;
    const route = this.view.boatRoutes.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect(), event.pointerType === "mouse" ? 14 : 24);
    if (!route) return false;
    playSfx("click");
    this.hud.hideInspect();
    this.focus = null;
    this.routeCard.show(route.id);
    return true;
  }

  private rideTrain(id: number, stop: number, drive: boolean): void {
    if (!this.playing) return;
    const onFoot = this.walk.active;
    if (stop < 0 && onFoot) {
      // From where they stand, the next stop
      let near = Infinity;
      trainTrack(trainLines(this.city).find((line) => line.id === id)!).stops.forEach((_, i) => {
        const at = this.view.trains.exitOf(id, i);
        const d = at ? Math.hypot(at.x - this.walk.x, at.z - this.walk.z) : Infinity;
        if (d < near) [near, stop] = [d, i];
      });
    }
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.setTool("inspect");
    this.hud.hideInspect();
    const sounds = { bell: "bell", good: "cash", bad: "horn" } as const;
    const on = this.trainRide.begin(id, stop, drive, {
      camera: this.camera.camera,
      canvas: this.canvas,
      layer: this.view.trains,
      track: () => {
        const line = trainLines(this.city).find((entry) => entry.id === id);
        return line ? trainTrack(line) : null;
      },
      taken: () => this.trainDrivers.has(id),
      tell: (train) => {
        if (this.mode === "multi") this.socket?.emit("peer", train ? { k: "t", line: id, s: train.s, dir: train.dir, speed: train.speed, stop: train.stop } : { k: "t", line: id, off: true });
      },
      earn: (amount) => void wallet.earn("train", amount),
      sound: (name) => playSfx(sounds[name]),
      hum: (speed) => loopSound("lift", Math.min(0.5, speed / 26), speed / 14),
      onStop: (at, x, z, aside) => {
        document.body.classList.remove("skate-mode", "train-mode");
        this.view.setWalking(false);
        this.camera.lookAt(x, z);
        this.camera.update(0);
        const exit = onFoot && !aside ? this.view.trains.exitOf(id, at) : null;
        if (exit) this.commitWalkStart(exit.x, exit.z, 0);
      },
    });
    if (!on) return this.flash("Auf dieser Linie fährt noch kein Zug.");
    document.body.classList.add("skate-mode", "train-mode");
    this.view.setWalking(true);
  }

  /** Drivers who left or lost their connection hand the train back to the timetable. */
  private checkTrainDrivers(): void {
    const { driven } = this.view.trains;
    for (const [id, train] of driven) {
      if (this.trainRide.driving && this.trainRide.id === id) continue;
      if (Date.now() / 1000 - train.at < 5) continue;
      driven.delete(id);
      this.trainDrivers.delete(id);
    }
  }

  /** A train or a stop was tapped. */
  private trainTap(event: PointerEvent): boolean {
    if (this.laying || trainLines(this.city).length === 0) return false;
    const rect = this.canvas.getBoundingClientRect();
    const spot = new THREE.Vector3();
    const { camera } = this.camera;
    camera.updateMatrixWorld();
    let best: { id: number; stop: number } | null = null;
    let near = 1;
    for (const target of this.view.trains.targets()) {
      const far = camera.position.distanceTo(spot.set(target.x, target.y, target.z));
      if (this.walk.active && far > 60) continue;
      spot.project(camera);
      if (spot.z > 1) continue;
      // As large as it looks, but never smaller than a finger
      const size = Math.max(event.pointerType === "mouse" ? 12 : 22, (3.4 / far) * rect.height);
      const d = Math.hypot(rect.left + (spot.x * 0.5 + 0.5) * rect.width - event.clientX, rect.top + (0.5 - spot.y * 0.5) * rect.height - event.clientY) / size;
      if (d < near) [near, best] = [d, target];
    }
    if (!best) return false;
    playSfx("click");
    this.hud.hideInspect();
    this.focus = null;
    this.trainCard.show(best.id, best.stop);
    return true;
  }

  /** The start arch of a race was tapped. */
  private raceTap(event: PointerEvent): boolean {
    if (this.races.riding || this.laying) return false;
    const race = this.raceLayer.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect(), event.pointerType === "mouse" ? 26 : 36);
    if (!race) return false;
    playSfx("click");
    this.hud.hideInspect();
    this.focus = null;
    this.races.show(race);
    return true;
  }

  private receiveRace(id: string, name: string, body: { act?: unknown; race?: unknown; duel?: unknown; wait?: unknown }): void {
    if (body.act === "second") {
      this.stickers.set(id, performance.now() + 5 * 60_000);
      return;
    }
    void this.races.refresh().then(() => {
      if (body.act !== "go" || this.races.riding) return;
      const wait = Number(body.wait) || 0;
      const call = this.races.invited(String(body.race), String(body.duel), name, wait);
      if (!call) return;
      this.raceCall = { ...call, until: performance.now() + (wait - 1) * 1000 };
      playSfx("horn");
    });
  }

  private showSignal(key: string, x: number, z: number, name: string, slot: number): void {
    this.signals.signal(key, x, Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y), z, name, slotColor(slot));
  }

  private searchable(): SearchHit[] {
    const tools = new Map<number, string>(Object.entries(SERVICES).map(([tool, kind]) => [kind as number, tool]));
    const mates: SearchHit[] = this.mode === "multi" ? this.peers.filter((peer) => peer.id !== this.playerId).map((peer) => ({ id: `m${peer.id}`, kind: "person", title: peer.name, also: "Freund Mitspieler Koop", note: peer.doing ? `Mitspieler, ${peer.doing}` : "Mitspieler", mate: peer.id, far: 0 })) : [];
    const places = (this.city.progress?.places ?? []).map((place): SearchHit => ({ id: `o${place.id}`, kind: "place", title: place.name, also: `${PLACE_KINDS[place.kind]} Ort`, note: PLACE_KINDS[place.kind]!, spot: place.id, far: 0 }));
    return [
      ...places,
      ...placeHits(this.city, tools, this.camera.target),
      ...buildHits([...BUILD_MENU, { id: "terrain", label: "Gelände", icon: "terrain", blurb: "", items: LAND_TOOLS }], (item) => this.hud.toolLock(item.tool)),
      ...mates,
      ...this.searchActions().map(({ title, also, note, does }, i): SearchHit => ({ id: `a${i}`, kind: "action", title, also, note, ...(does ? { does } : {}) })),
      ...helpHits(isCompactHud()),
    ];
  }

  private searchActions(): { title: string; also: string; note: string; /** Other word than "Loslegen". */ does?: string; run: () => void }[] {
    const press = (selector: string) => () => document.querySelector<HTMLElement>(selector)?.click();
    const view = (id: string) => press(`.ov-pick-btn[data-ov="${id}"]`);
    const settings = (id: string) => () => {
      this.hud.setDemandOpen(true);
      document.querySelector(id)?.scrollIntoView({ block: "center" });
    };
    const services = this.city.services;
    const harbor = services.indexOf(ServiceKind.Harbor);
    const list: ReturnType<Game["searchActions"]> = [
      { title: "Surfen", also: "Welle Brett Meer Tube", note: "Sofort an die Wellen", run: () => this.startSurfing(harbor) },
      { title: "Wakeboard fahren", also: "Boot Wasser Brett", note: "Hinter dem Boot", run: () => this.startWakeboarding(harbor) },
      { title: "Bootsstrecken", also: "Wakeboard Kicker Rail Slider Hindernis Boot Runde Route Strecke bauen", note: "Eigene Runden mit Hindernissen", run: () => this.routeCard.show() },
      { title: "Jetski fahren", also: "Wasser Motor Meer Freund ziehen", note: "Über die Wellen springen", run: () => this.startWaterRide("jetski") },
      { title: "Kitesurfen", also: "Wind Drachen Wasser springen", note: "Hohe Sprünge mit Wind", run: () => this.startWaterRide("kite") },
      { title: "Segeln", also: "Segelboot Wind Wasser Boot", note: "Mit dem Wind ums Eiland", run: () => this.startWaterRide("sail") },
      { title: "Forschungsboot fahren", also: "Boot Schiff Meer Ufer aussteigen anlegen", note: "Ums Eiland, am Ufer aussteigen", run: () => this.startWaterRide("boat") },
      { title: "Auf einem Delfin reiten", also: "Delfin Tier Meer tauchen", note: "Tauchen und springen", run: () => this.startWaterRide("dolphin") },
      { title: "Pitbike fahren", also: "Motorrad Motocross", note: "Durch die Stadt", run: () => this.startCityPitbike() },
      { title: "Auto fahren", also: "Wagen Cabrio Pickup Motocross Tanken Sprit Driften Handbremse Donut mitnehmen Fahrzeug Garage", note: "Driften und Freunde mitnehmen", run: () => this.startLandRide("car") },
      { title: "BMX fahren", also: "Fahrrad Rad Tailwhip Bunny Hop Rampe", note: "Tricks auf Rampen", run: () => this.startLandRide("bmx") },
      { title: "Bagger fahren", also: "graben Gelände Erde Digger", note: "Gelände von Hand formen", run: () => this.startCityExcavator() },
      { title: "Schneemobil fahren", also: "Motorschlitten Schnee ziehen Schlitten", note: "Über den Schnee, Freunde ziehen", run: () => this.startLandRide("sled") },
      { title: "Einschienenbahn", also: "Bahn Zug Monorail Linie Haltestelle Schwebebahn mitfahren fahren", note: "Linien bauen, mitfahren, selbst steuern", run: () => this.trainCard.show(null) },
      { title: "Foto machen", also: "Fotomodus Bild Screenshot Kamera Postkarte ausblenden", note: "Alles ausblenden und abdrücken", run: () => this.openPhoto() },
      { title: "Fotoalbum", also: "Bilder Fotos Erinnerung Album", note: "Fotos aus dieser Stadt", run: () => this.album.show() },
      { title: "Atelier", also: "malen zeichnen Design Brett Shirt Kleidung Flagge Sticker Graffiti selbst gemalt bemalen", note: "Brett, Shirt, Stadtflagge und Graffiti selbst malen", run: () => this.atelier.show() },
      { title: "Orte", also: "Lieblingsort Viertel Straße Name benennen merken Schild", note: "Hinspringen und Namen geben", run: () => this.placesCard.show() },
      { title: "Rennen", also: "Strecke Tore Herausforderung Duell Wette SKATE Punkte Bestzeit Geist", note: "Strecken bauen und gegen Freunde fahren", run: () => this.races.show() },
      { title: "Feste", also: "Fest Party Strandparty Stadtfest Konzert Weihnachtsmarkt Contest Feuerwerk Lagerfeuer feiern", note: "Etwas feiern", run: () => this.festCard.show(this.camera.target.x, this.camera.target.z) },
      { title: "Rekorde der Stadt", also: "Rekord Bestenliste Highscore beste Punkte Rangliste", note: "Wer am besten fährt", run: () => this.races.showMarks() },
      { title: "Zu Fuß gehen", also: "laufen First Person Spaziergang", note: "Durch die Stadt laufen", run: press("#toggle-walk") },
      { title: "Städte und Hauptmenü", also: "laden wechseln Raum Lobby Profil", note: "Andere Stadt spielen", run: press("#open-lobby") },
      { title: "Familien und Bewohner", also: "Leute Politik Verzeichnis", note: "Wer hier wohnt", run: press("#open-families") },
      { title: "Stadtrundfahrt", also: "Autofahrt Kamera Rundfahrt Tour zuschauen Film automatisch", note: "Die Kamera fährt von allein durch die Stadt", run: () => this.startTour() },
      { title: "Einsätze", also: "Feuerwehr Brand löschen Polizei Dieb Verfolgung jagen Flucht Krankenwagen Rettung Notruf Gefängnis", note: "Löschen, retten, jagen, fliehen", run: () => this.callCard.show() },
      { title: "Entdeckerpass", also: "Stempel Aufgaben Quest Einstieg anfangen Hilfe lernen ausprobieren", note: `${this.pass.count} von ${STAMPS.length} Stempeln`, run: () => this.passCard.show() },
      { title: "Laden", also: "Geld Taler kaufen Shop Design Klamotten Spende Konto", note: `Du hast ${wallet.coins.toLocaleString("de-DE")} Taler`, run: () => this.shop.open() },
      { title: "Aufträge", also: "Quest Ziele Aufgaben Mission", note: "Was als Nächstes zählt", run: press("#open-brief") },
      { title: "Einstellungen", also: "Menü Optionen Settings", note: "Ton, Grafik und mehr", run: () => this.hud.setDemandOpen(true) },
      { title: "Lautstärke ändern", also: "Ton Musik Sound leiser lauter Regen Rauschen stumm", note: "Musik, Umgebung, Effekte", run: settings("#snd-master") },
      { title: "Grafik ändern", also: "Qualität ruckelt Leistung schneller schön", note: "Schöner oder schneller", run: settings("#gfx-quality") },
      { title: "Neu im Update", also: "Was ist neu Bilder Karten Meldung", note: "Die Bilder zum letzten Update noch mal", run: press("#open-news") },
      { title: "Neuigkeiten", also: "Patchnotes Update Version Änderungen", note: "Was sich geändert hat", run: press("#open-notes") },
      { title: "Fehler melden", also: "Bug Problem kaputt", note: "Mit Bild verschicken", run: press("#open-bug") },
      { title: "Dev-Menü", also: "Wellen Uhrzeit Wetter Regen Nacht einstellen Entwickler", note: "Wellen, Uhrzeit, Wetter", run: () => openDevMenu() },
      { title: "Ansicht Strom", also: "Overlay Stromnetz Leitung", note: "Wo Strom ankommt", run: view("power") },
      { title: "Ansicht Wind", also: "Overlay Windrad stürmisch wehen", note: "Wo der Wind am stärksten weht", run: view("wind") },
      { title: "Ansicht Wasser", also: "Overlay Wassernetz Leitung", note: "Wo Wasser ankommt", run: view("water") },
      { title: "Ansicht Stimmung", also: "Overlay Zufriedenheit glücklich", note: "Wer zufrieden ist", run: view("mood") },
      { title: "Ansicht Dienste", also: "Overlay Polizei Feuerwehr Klinik Reichweite", note: "Wie weit sie reichen", run: view("services") },
      { title: "Ansicht Logistik", also: "Overlay Spedition LKW Handel", note: "Wege der Laster", run: view("logistics") },
      { title: "Ansicht Höhen", also: "Overlay Höhenlinien Berg Gelände", note: "Linien im Gelände", run: view("contour") },
      { title: "Ansicht Wellen", also: "Overlay Swell surfen Wellenhöhe", note: "Höhe und Richtung", run: view("surf") },
      { title: "Ansicht Verkehr", also: "Overlay Stau Straßen Autos frei", note: "Wo Autos stehen", run: view("traffic") },
      { title: "Ansicht aus", also: "Overlay Zonen ausblenden normal", note: "Stadt ohne Farben", run: view("off") },
    ];
    list.push({ title: "Haus des Tages", also: "Herz Herzen Bewertung bestes schönstes Zuhause Besuch andere Spieler", note: "Das beliebteste Zuhause auf allen Inseln", run: () => this.openHouseBoard() });
    if (!this.guest) list.push({ title: "Markt der Inseln", also: "Handel handeln Händler tauschen Tausch verkaufen anbieten Angebot Ware Holz Erz Fisch Wild", note: "Mit anderen Inseln handeln", run: () => this.ensureVoyage().stall.show(false) });
    if (!this.guest) list.push(
      { title: "Andere Inseln besuchen", also: "Seekarte Insel Händlerdorf Dorfmarkt Handel Piraten Überfahrt Reise Boot Forschungsboot Meer Freunde besuchen", note: "Mit dem Forschungsboot hinfahren", run: () => this.sailAway() },
      { title: "Zum Forschungsboot", also: "Boot finden wo ist mein Schiff Meer", note: "Zeigt, wo es liegt", run: () => this.findBoat() },
    );
    const boat = this.ownBoat();
    if (boat) list.push({ title: "Tauchen", also: "Harpune Fische Unterwasser Meer Schatz Forschungsboot", note: "Von deinem Boot aus", run: () => this.startDive(boat.id) });
    const lift = services.indexOf(ServiceKind.SkiLift);
    if (lift >= 0) list.push({ title: "Snowboard fahren", also: "Piste Abfahrt Berg", note: "Oben am Gipfel starten", run: () => { pickSort(false); this.startSnowboarding(lift); } }, { title: "Ski fahren", also: "Piste Abfahrt Berg Snowblades", note: "Oben am Gipfel starten", run: () => { pickSort(true); this.startSnowboarding(lift); } }, { title: "Vom Schneemobil ziehen lassen", also: "Snowboard Ski Seil Motorschlitten", note: "Ein Fahrer kommt zu dir auf die Piste", run: () => {
      this.startSnowboarding(lift);
      this.snowboardRide.toggleTow();
    } }, { title: "Lift fahren", also: "Sessellift Gondel", note: "Im Sessel nach oben", run: () => this.startSnowboarding(lift, true) });
    const skate = services.indexOf(ServiceKind.Skatepark);
    if (skate >= 0) list.push({ title: "Skateboard fahren", also: "Skatepark", note: "Im Skatepark", run: () => this.skateAt(skate) });
    if (services.indexOf(ServiceKind.Tierpark) >= 0) list.push({ title: "Erlebnispark betreten", also: "Achterbahn Zoo Freizeitpark", note: "Drinnen bauen und fahren", run: () => { this.showCell(cellCoords(this.city, services.indexOf(ServiceKind.Tierpark))); } });
    if (this.canLiveHere) {
      const own = this.ownHomes.filter((home) => homeStands(this.city, home));
      for (const home of own) list.push({ title: own.length > 1 ? `Nach Hause: ${HOME_KINDS[home.kind]!.name}` : "Nach Hause", also: "Zuhause Haus Wohnung einrichten Möbel Garage Pool", note: "In deine eigenen vier Wände", run: () => this.enterHome(home) });
      if (own.length === 0) list.push({ title: "Eigenes Zuhause", also: "Haus Wohnung einziehen Möbel Garage Pool bauen", note: "Im Baumenü unter Stadt, der Bungalow kostet 100 Taler", run: () => this.setTool("own_bungalow") });
      for (const home of this.city.progress?.homes ?? []) if (home.owner !== this.profileId && homeStands(this.city, home)) list.push({ title: `${home.name} besuchen`, also: "Zuhause Haus Freund Besuch", note: HOME_KINDS[home.kind]!.name, run: () => this.enterHome(home) });
    }
    if (hasSeaworld(this.city)) list.push({ title: "Meereswelt betreten", also: "Aquarium Fische", note: "Deine Fische ansehen", run: () => this.enterSeaworld() });
    if (this.mode === "multi") list.push({ title: "Chat", also: "schreiben Nachricht Koop", note: "Mit allen im Raum", run: press("#open-chat") });
    // Nothing is played there, a card or a view opens
    const cards = new Set(["Bootsstrecken", "Einschienenbahn", "Fotoalbum", "Atelier", "Orte", "Rennen", "Feste", "Rekorde der Stadt", "Städte und Hauptmenü", "Familien und Bewohner", "Einsätze", "Entdeckerpass", "Laden", "Aufträge", "Einstellungen", "Lautstärke ändern", "Grafik ändern", "Neu im Update", "Neuigkeiten", "Fehler melden", "Dev-Menü", "Haus des Tages", "Markt der Inseln", "Seekarte", "Eigenes Zuhause", "Chat"]);
    for (const entry of list) {
      if (cards.has(entry.title)) entry.does = "Öffnen";
      else if (entry.title.startsWith("Ansicht ")) entry.does = "Anzeigen";
      else if (entry.title.startsWith("Nach Hause") || entry.title.endsWith(" besuchen") || entry.title === "Meereswelt betreten") entry.does = "Hineingehen";
      else if (entry.title === "Erlebnispark betreten") entry.does = "Hinfliegen";
    }
    return list;
  }

  private searched(hit: SearchHit): void {
    if (hit.kind === "action") {
      this.searchActions().find((action) => action.title === hit.title)?.run();
      return;
    }
    if (hit.spot) {
      const place = this.city.progress?.places?.find((entry) => entry.id === hit.spot);
      if (place) this.flyToPlace(place);
      return;
    }
    if (hit.tool) {
      if (hit.warn) this.flash(hit.warn);
      this.hud.setMenuOpen(true);
      if (!hit.warn) this.setTool(hit.tool as ToolId);
      return;
    }
    if (hit.mate) {
      const place = this.view.peerFigures.watch(hit.mate)?.pos;
      this.mateShown = hit.mate;
      if (place) this.camera.focusNear(place.x, place.z);
      return;
    }
    if (hit.cell === undefined) return;
    const { x, y } = cellCoords(this.city, hit.cell);
    const world = cellToWorld(this.city, x, y);
    this.focus = null;
    this.hud.hideInspect();
    this.camera.focusNear(world.x, world.z);
    this.signals.found(world.x, cityGroundY(this.city, world.x, world.z), world.z, this.cityMoveHeight(hit.cell) + 3);
  }

  private pinchPoints(): TouchPoint[] {
    const out = this.touchPoints;
    out.length = 0;
    for (const [id, p] of this.pointers) out.push({ id, x: p.x, y: p.y });
    return out;
  }

  private movePinch(): void {
    if (this.pointers.size < 2) return;
    const cam = this.twoFinger.update(this.pinchPoints());
    if (cam.zoom !== 1) {
      const [a, b] = this.touchPoints;
      this.camera.pinch(Math.pow(cam.zoom, zoomSens()), (a!.x + b!.x) / 2, (a!.y + b!.y) / 2, this.canvas.getBoundingClientRect());
    }
    if (cam.dAzimuth !== 0 || cam.dPolar !== 0) this.camera.orbit(cam.dAzimuth, cam.dPolar);
    if (Math.abs(cam.panX) > 0.01) this.camera.nudge(cam.panX, 0);
  }

  private updateStroke(cell: { x: number; y: number }): void {
    if (!this.anchor) return;
    this.strokeComplete = true;
    if (this.tool === "fill") {
      if (this.fillMode === "line") {
        const stroke = lineStroke(this.city, this.anchor.x, this.anchor.y, cell.x, cell.y);
        this.stroke = stroke.cells;
        this.strokeComplete = stroke.complete;
      } else {
        this.stroke = this.rectStroke(this.anchor.x, this.anchor.y, cell.x, cell.y, 31);
      }
    } else if (this.roadTool || this.tool === "line" || this.tool === "pipe" || this.tool === "bulldoze" || this.tool === "flatten" || this.tool === "raise" || this.erasing) {
      const stroke = lineStroke(this.city, this.anchor.x, this.anchor.y, cell.x, cell.y);
      this.stroke = stroke.cells;
      this.strokeComplete = stroke.complete;
    } else if (isSpread(SERVICES[this.tool])) {
      this.stroke = this.rectStroke(this.anchor.x, this.anchor.y, cell.x, cell.y).slice(0, SPREAD_MAX);
    } else if (SERVICES[this.tool]) {
      this.stroke = [cellIndex(this.city, this.anchor.x, this.anchor.y)];
    } else if (BUILDINGS[this.tool as keyof typeof BUILDINGS]) {
      this.stroke = [cellIndex(this.city, cell.x, cell.y)];
    } else {
      for (const index of brushCells(this.city, cell.x, cell.y, 1)) this.painted.add(index);
      this.stroke = [...this.painted];
    }
    this.refreshPreview();
    this.syncLock();
  }

  /** Turned by hand while placing, in steps of 15 degrees. */
  private funparkTurn = 0;
  private funparkSnap = localStorage.getItem("cityline.funparkSnap") !== "0";

  /** How a new snow park piece lies: along the run, turned by the player, and joined to its neighbour if wanted. */
  private funparkDraft(cell: number, kind: ServiceId): { tune: FunparkTune; snapped: boolean } {
    const tune: FunparkTune = { yaw: (funparkYaw(this.city, cell) + this.funparkTurn) % 360 };
    const joined = this.funparkSnap ? snapFunpark(this.city, cell, tune, kind) : null;
    return { tune: joined ?? tune, snapped: joined !== null };
  }

  private funparkShown = -1;

  private showFunpark(cell: number, kind: ServiceId): void {
    const tune = funparkTune(this.city, cell);
    const pose = funparkPose(this.city, cell);
    const fresh = this.funparkShown !== cell || document.body.dataset.inspect !== "on";
    this.funparkShown = cell;
    const joins = isGrindKind(kind) ? funparkJoins(this.city, cell, pose) : 0;
    const slope = Math.round((Math.atan(Math.abs(pose.rise)) * 180) / Math.PI);
    const kicker = kind === ServiceKind.FunparkKicker;
    const info = serviceInfo(kind);
    this.hud.showInspect({
      kind: "field",
      kicker: "Skigebiet · Funpark",
      title: kicker ? "Kicker" : kind === ServiceKind.FunparkRail ? "Rail" : kind === ServiceKind.FunparkBox ? "Funbox" : "Halfpipe",
      stats: [
        { icon: "box", label: "Länge", value: `${pose.len.toLocaleString("de-DE", { maximumFractionDigits: 1 })} m` },
        { icon: "home", label: "Liegt", value: slope === 0 ? "eben" : `${slope}° ${pose.rise < 0 ? "bergab" : "bergauf"}` },
        ...(isGrindKind(kind) ? [{ icon: "work" as const, label: "Verbunden", value: joins === 0 ? "mit keinem" : joins === 1 ? "an 1 Ende" : "an 2 Enden", tone: joins > 0 ? "good" as const : undefined }] : []),
      ],
      families: [],
      hires: [],
      funpark: { cell, kind, tune, yaw: Math.round((pose.yaw * 180) / Math.PI + 360) % 360, canSnap: joins < 2 && snapFunpark(this.city, cell, tune, kind) !== null },
      note: info?.blurb ?? null,
      budget: null,
      gift: null,
      canRotate: false,
    });
    if (!fresh || this.camera.walking) return;
    this.frameFunpark(pose);
    // The camera height follows the mountain on the way: aim once more after arriving
    const { azimuth } = this.camera;
    window.setTimeout(() => {
      if (this.funparkShown === cell && this.selected === cell && document.body.dataset.inspect === "on" && this.camera.azimuth === azimuth && !this.camera.walking) this.frameFunpark(funparkPose(this.city, cell));
    }, 1300);
  }

  /** Come close once, beside or above the window, so every change can be seen. */
  private frameFunpark(pose: FunparkPose): void {
    const sheet = document.querySelector<HTMLElement>("#inspector")!.getBoundingClientRect();
    const free = { left: -0.8, right: 0.8, bottom: -0.7, top: 0.7 };
    if (sheet.width > window.innerWidth * 0.6) free.bottom = 1.06 - (sheet.top / window.innerHeight) * 2;
    else if (sheet.left > window.innerWidth / 2) free.right = (sheet.left / window.innerWidth) * 2 - 1.1;
    else free.left = (sheet.right / window.innerWidth) * 2 - 0.9;
    const half = pose.len / 2 + 1;
    const points = [-1, 1].flatMap((end) => [0, 2.5].map((up) => new THREE.Vector3(pose.x + Math.sin(pose.yaw) * half * end, pose.y + pose.rise * half * end + up, pose.z + Math.cos(pose.yaw) * half * end)));
    this.camera.frame(points, free, 60, this.camera.polar);
  }

  private saveFunpark(tune: FunparkTune | null): void {
    if (this.selected < 0) return;
    const cell = this.selected;
    this.view.previewFunpark(this.city, cell, null);
    this.applyLocal({ type: "funpark", index: cell, tune });
    this.showCell(cellCoords(this.city, cell));
  }

  /** Direction a fresh preview faces: towards the road, on the slope down the piste. */
  private startRot(idx: number): number {
    return (this.freeRot(idx) + this.buildTurn) & 3;
  }

  /** Funpark pieces are tuned and lifts have two ends: those always ask. */
  private get buildsAtOnce(): boolean {
    const service = SERVICES[this.tool];
    return !buildAsks() && this.ownTool < 0 && isCityConfirmTool(this.tool) && this.tool !== "ski_lift" && !(service && isFunparkService(service));
  }

  /** The chosen object can be turned with R before it is set down. Lifts and piers get their direction from their two ends. */
  private get turnsInHand(): boolean {
    return isCityToolRotatable(this.tool) && this.tool !== "ski_lift" && this.tool !== "pier" && !this.tool.startsWith("fence_") && !this.terraformModeOf(this.tool);
  }

  private freeRot(idx: number): number {
    if (!isCityToolRotatable(this.tool)) return 0;
    const service = SERVICES[this.tool];
    if (service === ServiceKind.Parking) return parkingRot(this.city, idx, null);
    return service && isSkiService(service) ? downhillRot(this.city, idx) : defaultCityBuildingRot(this.city, idx);
  }

  private refreshPreview(): void {
    // Moving the mouse onto the card empties the stroke; the building in hand still stands where it was put
    const pending = this.cityPlacement.anchor;
    if (this.stroke.length === 0 && pending && isCityConfirmTool(this.tool)) this.stroke = [cellIndex(this.city, pending.x, pending.y)];
    const linked = this.roadTool || this.tool === "line" || this.tool === "pipe" || this.tool === "bulldoze" || this.tool === "flatten" || this.tool === "raise" || this.erasing;
    const broken = linked && (!this.strokeComplete || this.strokeHasGap());
    // A brush shows its ring; single fields under it say nothing (and would always be red)
    if (this.terraformModeOf(this.tool)) return this.view.setPreview(this.city, [], []);
    const legal: boolean[] = [];
    const supplied: boolean[] = [];
    const decks: boolean[] = [];
    let running = 0;
    for (const index of this.stroke) {
      const existing = this.isExistingLink(index);
      const allowed = !broken && (this.canUse(index) || existing) && !this.denied.has(index);
      const cost = allowed && !existing && !this.erasing && this.tool !== "bulldoze" ? this.cellCost(index) : 0;
      const accept = allowed && this.city.funds >= running + cost;
      legal.push(accept);
      if (accept && cost > 0) running += cost;
      supplied.push(accept && this.ghostSupplied(index));
      decks.push(this.roadTool && isWater(this.city, index));
    }
    const service = SERVICES[this.tool];
    const radius = service ? (serviceInfo(service)?.radius ?? 0) : 0;
    if (service === ServiceKind.SkiLift && this.stroke.length === 1) {
      const idx = this.stroke[0]!;
      const pair = this.liftPair;
      this.view.setPreview(this.city, [], []);
      this.view.setBuildGhost(this.city, null);
      if (pair) this.view.setSkiLiftPreview(this.city, pair.valley, pair.summit, this.skiLiftProblem(pair.valley, pair.summit) === null, this.liftModel, this.liftEnd);
      else this.view.setSkiLiftPreview(this.city, idx, null, this.liftBranch !== null || this.canPlaceSkiStation(idx), this.liftModel);
      return;
    } else {
      this.view.setSkiLiftPreview(this.city, null, null, true);
    }
    if ((service === ServiceKind.Tierpark || service === ServiceKind.Seaworld) && this.stroke.length === 1) {
      // Erlebnispark and Meereswelt cover 3×3 cells around the clicked cell: show the whole lot.
      const lot = tierparkCells(this.city, this.stroke[0]) ?? this.stroke;
      this.view.setPreview(this.city, lot, lot.map(() => legal[0] === true), radius, lot.map(() => true));
      this.view.setBuildGhost(this.city, { cell: this.stroke[0]!, tool: this.tool, rot: 0, ok: legal[0] === true, serviceKind: service });
      return;
    }
    if (service === ServiceKind.Skatepark && this.stroke.length === 1) {
      const lot = skateparkCells(this.city, this.stroke[0]) ?? this.stroke;
      this.view.setPreview(this.city, lot, lot.map(() => legal[0] === true), radius, lot.map(() => true));
      this.view.setBuildGhost(this.city, { cell: this.stroke[0]!, tool: this.tool, rot: 0, ok: legal[0] === true, serviceKind: service });
      return;
    }
    if (service === ServiceKind.Airport && this.stroke.length === 1) {
      // The Airport covers 3×2 cells around its anchor cell: show the whole airfield lot.
      const lot = airportCells(this.city, this.stroke[0]) ?? this.stroke;
      this.view.setPreview(this.city, lot, lot.map(() => legal[0] === true), radius, lot.map(() => true));
      this.view.setBuildGhost(this.city, { cell: this.stroke[0]!, tool: this.tool, rot: 0, ok: legal[0] === true, serviceKind: service });
      return;
    }
    if (this.tool === "fill") {
      const validCount = legal.filter(Boolean).length;
      this.updateBuildModeBar(validCount, running);
    }
    this.view.setPreview(this.city, this.stroke, legal, radius, supplied, decks);
    if (this.stroke.length === 1 && isCityConfirmTool(this.tool)) {
      const idx = this.stroke[0]!;
      const bInfo = BUILDINGS[this.tool as keyof typeof BUILDINGS];
      const rot = this.cityPlacement.hasPending ? this.cityPlacement.rot : this.startRot(idx);
      this.view.setBuildGhost(this.city, {
        cell: idx,
        tool: this.tool,
        rot,
        ok: legal[0] === true,
        serviceKind: service,
        zone: bInfo?.zone,
        level: bInfo?.level,
        ...(service && isFunparkService(service) ? { tune: this.funparkDraft(idx, service).tune } : {}),
      });
    } else {
      this.view.setBuildGhost(this.city, null);
    }
  }

  private isExistingLink(index: number): boolean {
    if (this.erasing) return false;
    if (this.tool === "line") return isLine(this.city, index);
    if (this.tool === "pipe") return isPipe(this.city, index);
    if (this.tool === "road") return isRoad(this.city, index) && !isDirt(this.city, index);
    if (this.tool === "dirt") return isDirt(this.city, index);
    if (this.tool === "avenue") return isAvenue(this.city, index) && isLine(this.city, index);
    return false;
  }

  private ghostSupplied(index: number): boolean {
    const building = BUILDINGS[this.tool as keyof typeof BUILDINGS];
    if (!building) return true;
    return wouldReceiveSupply(this.city, index, POWER_BIT, building.zone) && wouldReceiveSupply(this.city, index, WATER_BIT, building.zone);
  }

  private strokeHasGap(): boolean {
    if (this.erasing) return !strokeConnected(this.city, this.stroke);
    if (this.tool === "line") {
      const placeable = this.stroke.filter((index) => this.canUse(index) || isLine(this.city, index));
      return !strokeConnected(this.city, placeable);
    }
    if (this.tool === "pipe") {
      const placeable = this.stroke.filter((index) => this.canUse(index) || isPipe(this.city, index));
      return !strokeConnected(this.city, placeable);
    }
    if (!this.roadTool) return !strokeConnected(this.city, this.stroke);
    const placeable = this.stroke.filter((index) => this.canUse(index) || isRoad(this.city, index));
    return !strokeConnected(this.city, placeable);
  }

  private commit(rot?: number): void {
    const preview = this.stroke;
    const stripping = this.erasing;
    const linked = this.roadTool || this.tool === "line" || this.tool === "pipe" || this.tool === "bulldoze" || this.tool === "flatten" || this.tool === "raise" || stripping;
    const broken = linked && (!this.strokeComplete || this.strokeHasGap());
    const legal: number[] = [];
    let running = 0;
    if (!broken) {
      for (const index of preview) {
        if (this.denied.has(index)) continue;
        if (stripping) {
          if (this.tool === "line" && isLine(this.city, index)) legal.push(index);
          else if (this.tool === "pipe" && isPipe(this.city, index)) legal.push(index);
          continue;
        }
        if (this.isExistingLink(index)) continue;
        if (!this.canUse(index)) continue;
        const cost = this.tool === "bulldoze" ? 0 : this.cellCost(index);
        if (this.city.funds < running + cost) continue;
        legal.push(index);
        running += cost;
      }
    }
    this.stroke = [];
    this.strokeComplete = true;
    this.erasing = false;
    this.painted.clear();
    this.anchor = null;
    this.lockSig = "";
    this.view.setPreview(this.city, [], []);
    if (broken) {
      if (this.mode === "multi") this.socket?.emit("unlock");
      playSfx("reject");
      this.flash("Die Strecke hat eine Lücke (Kartenrand oder belegte Felder). Über Wasser wird die Straße zur Brücke.");
      return;
    }
    if (legal.length === 0) {
      if (this.mode === "multi") this.socket?.emit("unlock");
      playSfx("reject");
      this.flash(this.rejectReason(preview));
      return;
    }
    if (this.ownTool >= 0) return this.buildHome(legal[0]!, rot);
    if (this.tool === "bulldoze") {
      const heavy = legal.some((index) => {
        if (this.city.levels[index] > 0) return true;
        const service = this.city.services[index];
        return service !== ServiceKind.None && service !== ServiceKind.Lamp;
      });
      if (heavy && !window.confirm("Gebäude wirklich abreißen? Du bekommst nur einen Teil des Preises zurück.")) {
        if (this.mode === "multi") this.socket?.emit("unlock");
        return;
      }
    }
    const command = stripping
      ? { type: "strip" as const, cells: legal, layer: this.tool === "pipe" ? "pipe" as const : "line" as const }
      : this.command(legal, rot);
    const result = applyCommand(this.city, command);
    if (result.applied.length > 0) {
      refreshUtilities(this.city);
      if (this.tool === "bulldoze" || stripping) this.view.noteDemolished(result.applied);
      else {
        this.view.noteBuilt(result.applied);
        if (this.tool !== "flatten" && this.tool !== "raise" && command.type !== "fill") {
          const layer = command.type === "line" ? "line" : command.type === "pipe" ? "pipe" : "bulldoze";
          this.offerUndo({ cells: [...result.applied], layer, label: this.toolLabel(), spent: result.spent ?? running });
        }
      }
      if (this.tool === "bulldoze" || stripping) playSfx("demolish");
      else playSound(buildSound(this.tool));
    }
    if (this.mode === "single") this.rememberWorker(true);
    // Keep the build tool active (B8); never open inspect/car after a place (B2).
    this.focus = null;
    this.hud.hideInspect();
    this.publish();
    // Emit command before unlock so the partner cannot steal the cells mid-apply.
    if (this.mode === "multi") {
      this.socket?.emit("command", { id: crypto.randomUUID(), command });
      this.socket?.emit("unlock");
    }
    if (!result.ok) {
      playSfx("reject");
      this.flash(this.formatRejectReason(result.reason, command));
    } else if (result.reason) this.flash(REASONS[result.reason] ?? result.reason);
    else if (command.type === "service" && command.kind === ServiceKind.Lamp && result.applied.length > 0) {
      // 0.138.1 QOL: a lamp without power stays dark at night — say so right away.
      const at = command.index;
      if ((this.city.utility[at] & POWER_BIT) === 0) this.flash("Laterne gebaut — sie leuchtet erst mit Strom (Straße/Leitung zum Kraftwerk).");
    }
    if (result.bonus) {
      this.hud.pulseFunds("good");
      this.flash(`${result.bonus.toLocaleString("de-DE")} € Zuschuss: Das wird in der Stadt gerade gebraucht.`);
    }
  }

  private formatRejectReason(reason: string | undefined, command: Command): string {
    const info = command.type === "service"
      ? serviceInfo(command.kind)
      : command.type === "build"
        ? buildingInfo(command.kind)
        : null;
    if (reason === "wood") {
      const need = info && "wood" in info && typeof info.wood === "number" ? info.wood : 0;
      const miss = Math.max(1, need - Math.floor(this.city.wood ?? 0));
      return need > 0
        ? `Noch ${miss} Holz nötig — baue eine Holzfällerhütte.`
        : REASONS.wood;
    }
    if (reason === "steel") {
      const need = info && "steel" in info && typeof info.steel === "number" ? info.steel : 0;
      const miss = Math.max(1, need - Math.floor(this.city.steel ?? 0));
      return need > 0
        ? `Noch ${miss} Stahl nötig — fördere Erz im Bergwerk.`
        : REASONS.steel;
    }
    if (reason === "funds") {
      const cost = info ? info.cost : 0;
      const miss = Math.max(1, cost - Math.floor(this.city.funds));
      return cost > 0
        ? `Noch ${miss.toLocaleString("de-DE")} € nötig (Kasse: ${Math.floor(this.city.funds).toLocaleString("de-DE")} €).`
        : REASONS.funds;
    }
    return REASONS[reason ?? "rejected"] ?? "Die Aktion wurde abgelehnt.";
  }

  private rejectReason(preview: number[]): string {
    if (this.tool === "fill") {
      const open = preview.filter((index) => this.canUse(index)).length;
      if (open > 0 && this.city.funds < COST.fill * open) return `Zu wenig Geld: ${open} ${open === 1 ? "Feld kostet" : "Felder kosten"} ${(COST.fill * open).toLocaleString("de-DE")} €. Mit dem Pinsel „Erde anheben“ geht es kostenlos.`;
      return "Aufschütten nur auf einem blauen Wasserfeld, nicht auf Land oder auf einer Brücke.";
    }
    const index = preview[0] ?? (this.anchor ? cellIndex(this.city, this.anchor.x, this.anchor.y) : -1);
    if (index < 0) return "Keine gültige Fläche unter dem Zeiger.";
    const priced = this.strokePrice(preview);
    if (priced.n > 0 && priced.cost > 0 && this.city.funds < this.minPlaceCost(preview)) {
      const cost = this.minPlaceCost(preview);
      const label = this.roadTool && isWater(this.city, index) ? "Brücke" : this.toolLabel();
      // 0.138: never a dead end — when the till is (nearly) empty, say how money comes back.
      const tip = this.city.funds < 1000 ? " Tipp: Wohn- und Gewerbegebiete bringen Steuern, erledigte Aufträge Geld; Abriss teurer Dienste senkt den Unterhalt." : "";
      return `Zu wenig Geld: ${label} kostet ${cost.toLocaleString("de-DE")} €, in der Kasse sind ${this.city.funds.toLocaleString("de-DE")} €.${tip}`;
    }
    if (this.tool === "road" || this.tool === "avenue" || this.tool === "dirt") return placeBlockReason(this.city, index, this.tool) ?? "Keine gültige Fläche unter dem Zeiger.";
    if (this.tool === "line") return placeBlockReason(this.city, index, "line") ?? "Keine gültige Fläche unter dem Zeiger.";
    if (this.tool === "pipe") return placeBlockReason(this.city, index, "pipe") ?? "Keine gültige Fläche unter dem Zeiger.";
    if (this.tool === "bulldoze") return placeBlockReason(this.city, index, "bulldoze") ?? "Keine gültige Fläche unter dem Zeiger.";
    if (this.tool === "flatten") return placeBlockReason(this.city, index, "sculpt", { mode: "flat" }) ?? "Keine gültige Fläche unter dem Zeiger.";
    if (this.tool === "raise") return placeBlockReason(this.city, index, "sculpt", { mode: "raise" }) ?? "Keine gültige Fläche unter dem Zeiger.";
    if (BUILDINGS[this.tool as keyof typeof BUILDINGS]) {
      return placeBlockReason(this.city, index, "build") ?? "Keine gültige Fläche unter dem Zeiger.";
    }
    const kind = SERVICES[this.tool];
    if (kind) return placeBlockReason(this.city, index, "service", { kind }) ?? "Keine gültige Fläche unter dem Zeiger.";
    return "Keine gültige Fläche unter dem Zeiger.";
  }

  private get roadTool(): boolean {
    return this.tool === "road" || this.tool === "avenue" || this.tool === "dirt";
  }

  private toolLabel(): string {
    if (this.tool.startsWith("fence_")) return FENCE_KINDS[this.fenceValue ?? -1]?.name ?? "Tor";
    const building = BUILDINGS[this.tool as keyof typeof BUILDINGS];
    if (building) return building.name;
    const kind = SERVICES[this.tool];
    if (kind) return serviceInfo(kind)?.name ?? "Dieses Gebäude";
    if (this.tool === "road") return "Straße";
    if (this.tool === "dirt") return "Trampelpfad";
    if (this.tool === "avenue") return "Allee";
    if (this.tool === "fill") return "Aufschütten";
    if (this.tool === "flatten") return "Einebenen";
    if (this.tool === "raise") return "Anheben";
    if (this.tool === "bulldoze") return "Abriss";
    if (this.tool === "line" || this.tool === "pipe") return "Leitung";
    const brush = this.terraformModeOf(this.tool);
    if (brush) return BRUSH_NAMES[brush];
    return "Das";
  }

  private canUse(index: number): boolean {
    if (this.tool === "inspect") return false;
    if (this.tool === "road" || this.tool === "avenue" || this.tool === "dirt") return canPlace(this.city, index, this.tool);
    if (this.tool === "fill") return canPlace(this.city, index, "fill");
    if (this.tool === "flatten") return canPlace(this.city, index, "sculpt", { mode: "flat" });
    if (this.tool === "raise") return canPlace(this.city, index, "sculpt", { mode: "raise" });
    if (BUILDINGS[this.tool as keyof typeof BUILDINGS]) return canPlace(this.city, index, "build");
    if (this.tool === "line") return canPlace(this.city, index, "line");
    if (this.tool === "pipe") return canPlace(this.city, index, "pipe");
    if (this.tool === "bulldoze") return canPlace(this.city, index, "bulldoze");
    const kind = SERVICES[this.tool];
    if (kind) return canPlace(this.city, index, "service", { kind });
    return false;
  }

  private cellCost(index: number): number {
    if (this.tool === "road") return isWater(this.city, index) ? COST.bridge : COST.road;
    if (this.tool === "dirt") return COST.dirt;
    if (this.tool === "avenue") return avenueCellCost(this.city, index);
    return this.cost();
  }

  private strokeCells(): number[] {
    if (this.stroke.length > 0) return this.stroke;
    const cell = this.hoverCell;
    if (!cell) return [];
    const index = cellIndex(this.city, cell.x, cell.y);
    return index >= 0 ? [index] : [];
  }

  private strokePrice(cells: readonly number[]): { n: number; cost: number; roads: number; bridges: number } {
    let n = 0;
    let cost = 0;
    let roads = 0;
    let bridges = 0;
    for (const index of cells) {
      if (this.isExistingLink(index) || !this.canUse(index) || this.denied.has(index)) continue;
      n += 1;
      cost += this.cellCost(index);
      if (this.roadTool && isWater(this.city, index)) bridges += 1;
      else roads += 1;
    }
    return { n, cost, roads, bridges };
  }

  private minPlaceCost(cells: readonly number[]): number {
    let min = 0;
    for (const index of cells) {
      if (!this.canUse(index) || this.denied.has(index) || this.isExistingLink(index)) continue;
      const cost = this.cellCost(index);
      if (min === 0 || cost < min) min = cost;
    }
    return min;
  }

  private cost(): number {
    if (this.tool.startsWith("fence_")) return this.fenceValue === null ? FENCE_GATE_COST : fenceCost(this.fenceValue);
    if (this.tool === "road") return COST.road;
    if (this.tool === "dirt") return COST.dirt;
    if (this.tool === "avenue") return COST.avenue;
    if (this.tool === "fill") return COST.fill;
    if (this.tool === "flatten") return COST.flatten;
    if (this.tool === "raise") return COST.raise;
    const building = BUILDINGS[this.tool as keyof typeof BUILDINGS];
    if (building) return building.cost;
    if (this.tool === "line" || this.tool === "pipe") return COST.line;
    if (this.tool === "bulldoze" || this.tool === "inspect" || this.terraformModeOf(this.tool)) return 0;
    return serviceInfo(SERVICES[this.tool] ?? 0)?.cost ?? COST.zone;
  }

  private command(cells: number[], rot?: number): Command {
    if (this.tool === "road" || this.tool === "avenue" || this.tool === "dirt") return { type: this.tool, cells };
    if (this.tool === "fill") return { type: "fill", cells };
    if (this.tool === "flatten") return { type: "sculpt", mode: "flat", cells };
    if (this.tool === "raise") return { type: "sculpt", mode: "raise", cells };
    const building = BUILDINGS[this.tool as keyof typeof BUILDINGS];
    if (building) return { type: "build", cells, kind: building.id, ...(typeof rot === "number" ? { rot } : {}) };
    if (this.tool === "line") return { type: "line", cells };
    if (this.tool === "pipe") return { type: "pipe", cells };
    if (this.tool === "bulldoze") return { type: "bulldoze", cells };
    const index = cells[0] ?? 0;
    const kind = SERVICES[this.tool];
    if (kind && isFunparkService(kind)) return { type: "service", index, kind, tune: this.funparkDraft(index, kind).tune };
    if (kind && cells.length > 1 && isSpread(kind)) return { type: "service", index, kind, cells };
    if (kind) return { type: "service", index, kind, ...(typeof rot === "number" ? { rot } : {}) };
    return { type: "zone", cells, zone: Zone.Residential };
  }


  /** 0.198: Place or move the pending single-building preview in the city and show the shared confirm bar. */
  private placeCityPreview(cell: { x: number; y: number }): void {
    if (this.tool === "ski_lift") {
      this.tapLift(cellIndex(this.city, cell.x, cell.y));
      return;
    }
    const idx = cellIndex(this.city, cell.x, cell.y);
    const autoRot = this.startRot(idx);
    this.cityPlacement.tap(cell, autoRot);
    this.anchor = cell;
    this.stroke = [idx];
    this.strokeComplete = true;
    if (this.buildsAtOnce) {
      this.commitCityConfirm();
      if (this.cityPlacement.hasPending) this.cancelCityConfirm();
      return;
    }
    this.refreshPreview();
    this.renderCityConfirmBar();
    playSfx("click");
  }

  /** A tap with the lift tool: the first sets one station, the second the other, later ones move them. */
  private tapLift(idx: number): void {
    const pair = this.liftPair;
    playSfx("click");
    if (this.liftBranch) return this.aimBranch(idx);
    if (!pair && !isSkiLiftStationFree(this.city, idx) || !pair && besideMidStation(this.city, idx)) {
      const mid = midStationNear(this.city, idx, CELL_SIZE * 2);
      if (mid) {
        const goal = this.skiLiftFirstCell;
        this.startLiftBranch(mid);
        if (this.liftBranch && goal !== null) this.aimBranch(goal);
        return;
      }
    }
    if (pair) {
      // On or right beside the other station: that one is meant from now on
      const other = this.liftEnd === "valley" ? "summit" : "valley";
      if (this.cellsApart(idx, pair[other]) <= 3 && this.cellsApart(idx, pair[other]) < this.cellsApart(idx, pair[this.liftEnd])) this.pickLiftEnd(other);
      else this.moveLiftStation(idx, true);
      return;
    }
    if (!this.canPlaceSkiStation(idx)) {
      this.showLift(idx);
      return;
    }
    if (this.skiLiftFirstCell !== null && this.skiLiftFirstCell !== idx) {
      this.liftPair = orderSkiLiftStations(this.city, this.skiLiftFirstCell, idx);
      this.liftEnd = this.liftPair.summit === idx ? "summit" : "valley";
      this.skiLiftFirstCell = null;
      this.showLift(idx);
      return;
    }
    this.skiLiftFirstCell = idx;
    this.showLift(idx);
  }

  /** A new lift that starts at an intermediate station: the player only says where it goes. */
  private startLiftBranch(mid: LiftMid): void {
    if (this.tool !== "ski_lift") this.setTool("ski_lift");
    this.focus = null;
    this.hud.hideInspect();
    const spot = branchDock(this.city, mid, -1, this.liftModel, (cell) => !this.denied.has(cell));
    if (spot === null) {
      playSfx("reject");
      this.flash(liftBranches(this.city, mid.lift, mid.cell).length >= LIFT_BRANCHES ? "Hier zweigen schon zwei Lifte ab. Mehr passen nicht." : "Neben dieser Zwischenstation ist kein freier, ebener Platz für einen zweiten Lift.");
      return;
    }
    this.liftBranch = mid;
    this.liftPair = null;
    this.skiLiftFirstCell = spot;
    this.showLift(spot);
  }

  /** The far end of a branch; its station beside the intermediate one moves to the side that fits. */
  private aimBranch(goal: number): void {
    const mid = this.liftBranch!;
    const dock = branchDock(this.city, mid, goal, this.liftModel, (cell) => !this.denied.has(cell));
    if (goal === dock || dock === null || this.cellsApart(goal, mid.cell) <= 3) {
      playSfx("reject");
      this.flash(this.cellsApart(goal, mid.cell) <= 3 ? "Das Ziel ist zu nah. Tippe weiter weg von der Zwischenstation." : "In diese Richtung ist neben der Zwischenstation kein Platz.");
      return;
    }
    this.skiLiftFirstCell = null;
    this.liftPair = orderSkiLiftStations(this.city, dock, goal);
    this.liftEnd = this.liftPair.summit === goal ? "summit" : "valley";
    this.showLift(goal);
  }

  private plotInSight = -1;

  /** Upright phone: the bar may not cover the plot the player just chose. */
  private keepPlotInSight(cell: number): void {
    if (cell === this.plotInSight) return;
    this.plotInSight = cell;
    const height = window.innerHeight;
    if (window.innerWidth >= height || window.innerWidth > 760 || !this.cityConfirmBar) return;
    const { x, y } = cellCoords(this.city, cell);
    const world = cellToWorld(this.city, x, y);
    const top = document.querySelector("#topbar")?.getBoundingClientRect().bottom ?? 0;
    const bar = this.cityConfirmBar.element.getBoundingClientRect().top;
    this.camera.keepInSight(new THREE.Vector3(world.x, sampleLiveTerrainHeight(this.city, world.x, world.z), world.z), 1 - (2 * (bar - 70)) / height, 1 - (2 * (top + 90)) / height);
  }

  private cellsApart(a: number, b: number): number {
    const p = cellCoords(this.city, a);
    const q = cellCoords(this.city, b);
    return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
  }

  private pickLiftEnd(end: "valley" | "summit"): void {
    if (!this.liftPair || this.liftBranch) return;
    this.liftEnd = end;
    this.showLift(this.liftPair[end]);
  }

  /** Exactly where the player put it. The higher station is always the upper one, whichever was set first. */
  private moveLiftStation(idx: number, settle: boolean): void {
    const pair = this.liftPair;
    if (!pair) return;
    if (this.liftBranch) {
      const dock = branchDock(this.city, this.liftBranch, idx, this.liftModel, (cell) => !this.denied.has(cell));
      if (dock === null || this.cellsApart(idx, this.liftBranch.cell) <= 3) return;
      this.liftPair = orderSkiLiftStations(this.city, dock, idx);
      this.liftEnd = this.liftPair.summit === idx ? "summit" : "valley";
      this.showLift(idx);
      return;
    }
    pair[this.liftEnd] = idx;
    if (settle) {
      this.liftPair = orderSkiLiftStations(this.city, pair.valley, pair.summit);
      this.liftEnd = this.liftPair.summit === idx ? "summit" : "valley";
    }
    this.showLift(idx);
  }

  private showLift(idx: number): void {
    const cell = cellCoords(this.city, idx);
    this.cityPlacement.tap(cell);
    this.anchor = cell;
    this.stroke = [idx];
    this.strokeComplete = true;
    this.refreshPreview();
    this.renderCityConfirmBar();
  }

  /** Finger on one of the two stations (or its sign): from now on it follows. */
  private grabLiftStation(event: PointerEvent): boolean {
    const pair = this.liftPair;
    if (!pair || this.tool !== "ski_lift" || event.button !== 0) return false;
    const rect = this.canvas.getBoundingClientRect();
    let best = event.pointerType === "mouse" ? 34 : 46;
    let hit: "valley" | "summit" | null = null;
    for (const end of ["valley", "summit"] as const) {
      const { x, y } = cellCoords(this.city, pair[end]);
      const world = cellToWorld(this.city, x, y);
      const ground = sampleLiveTerrainHeight(this.city, world.x, world.z);
      const onScreen = (height: number) => {
        const p = this.cursorNdc.set(world.x, ground + height, world.z).project(this.camera.camera);
        return p.z > 1 ? null : { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      };
      const foot = onScreen(0);
      if (!foot) continue;
      for (const height of [0, 8, 16, 24]) {
        const p = onScreen(height);
        const away = p ? Math.hypot(p.x - event.clientX, p.y - event.clientY) : Infinity;
        if (away >= best) continue;
        best = away;
        hit = end;
        this.liftDrag = { id: event.pointerId, dx: foot.x - event.clientX, dy: foot.y - event.clientY, moved: false };
      }
    }
    if (!hit) return false;
    this.pickLiftEnd(hit);
    this.canvas.setPointerCapture(event.pointerId);
    return true;
  }

  private dragLiftStation(event: PointerEvent): void {
    const drag = this.liftDrag!;
    if (!drag.moved && !this.tapMovedFar) return;
    drag.moved = true;
    const cell = this.pick({ clientX: event.clientX + drag.dx, clientY: event.clientY + drag.dy }, "ground");
    if (!cell) return;
    const idx = cellIndex(this.city, cell.x, cell.y);
    if (idx !== this.liftPair?.[this.liftEnd]) this.moveLiftStation(idx, false);
  }

  private endLiftDrag(): void {
    const moved = this.liftDrag?.moved;
    this.liftDrag = null;
    if (moved && this.liftPair) this.moveLiftStation(this.liftPair[this.liftEnd], true);
  }

  private rotateCityPreview(): void {
    if (this.tool === "pier" && this.pierDraft) {
      const nextDir = (this.pierDraft.plan.dir + 1) % 8;
      this.pierDraft.forcedDir = nextDir;
      this.pierDraft.plan = planPier(this.city, this.pierDraft.startX, this.pierDraft.startZ, this.pierDraft.endX, this.pierDraft.endZ, nextDir, this.pierDraft.heightC);
      this.view.piers.setPreview(this.pierDraft.plan.pieces, this.pierDraft.plan.ok);
      playSfx("click");
      this.renderCityConfirmBar();
      return;
    }
    if (!this.cityPlacement.hasPending || !this.cityPlacement.rotatable) return;
    this.cityPlacement.rotate();
    this.funparkTurn = (this.funparkTurn + 15) % 360;
    playSfx("click");
    this.refreshPreview();
    this.renderCityConfirmBar();
  }

  private canPlaceSkiStation(idx: number): boolean {
    return isSkiLiftStationFree(this.city, idx) && !besideMidStation(this.city, idx) && !this.denied.has(idx);
  }

  /** Why the lift between these two stations cannot be built right now, or null. */
  private skiLiftProblem(valley: number, summit: number): string | null {
    const docked = !this.liftBranch ? -1 : this.liftEnd === "summit" ? valley : summit;
    if ([valley, summit].some((cell) => cell !== docked && besideMidStation(this.city, cell))) return "Hier steht schon eine Zwischenstation. Lass ein Feld Abstand.";
    if ([valley, summit].some((cell) => (cell === docked ? !isSkiLiftStationFree(this.city, cell) || this.denied.has(cell) : !this.canPlaceSkiStation(cell)))) return "Beide Stationen brauchen ein freies Landfeld (kein Wasser, Strand, Straße oder Haus).";
    const span = validateSkiLiftSpan(this.city, valley, summit);
    if (!span.ok) return span.reason ?? "Hier geht kein Lift.";
    const cost = LIFT_MODELS[this.liftModel]!.cost;
    if (this.city.funds < cost) return `Zu wenig Geld (${cost.toLocaleString("de-DE")} € nötig).`;
    return null;
  }

  private cancelCityConfirm(): void {
    if (this.pierDraft) {
      this.pierDraft = null;
      this.view.piers.setPreview(null, true);
      this.cityConfirmBar?.hide();
      return;
    }
    if (this.liftPisteDraft) {
      this.runBuilder.close();
      return;
    }
    if (this.tool === "ski_lift" && (this.skiLiftFirstCell !== null || this.liftPair)) {
      this.skiLiftFirstCell = null;
      this.liftPair = null;
      this.liftBranch = null;
      this.view.setSkiLiftPreview(this.city, null, null, true);
      this.cityPlacement.cancel();
      this.cityConfirmBar?.hide();
      this.cancelStroke(false);
      this.flash("Lift zurückgesetzt. Setz die erste Station neu.");
      return;
    }
    this.cityPlacement.cancel();
    this.cityConfirmBar?.hide();
    this.view.setSkiLiftPreview(this.city, null, null, true);
    this.cancelStroke(false);
  }


  /** Coalesce pier drag updates to one plan/preview per frame. */
  private queuePierDrag(x: number, y: number): void {
    this.pierDragPoint = { x, y };
    if (this.pierDragFrame) return;
    this.pierDragFrame = requestAnimationFrame(() => {
      this.pierDragFrame = 0;
      this.flushPierDrag();
    });
  }

  private flushPierDrag(): void {
    const draft = this.pierDraft;
    const ptScreen = this.pierDragPoint;
    this.pierDragPoint = null;
    if (!draft || !ptScreen) return;
    const pt = this.pickWorldPoint(ptScreen.x, ptScreen.y);
    if (!pt) return;
    draft.endX = pt.x;
    draft.endZ = pt.z;
    draft.forcedDir = undefined;
    draft.plan = planPier(this.city, draft.startX, draft.startZ, pt.x, pt.z, draft.forcedDir, draft.heightC);
    this.view.piers.setPreview(draft.plan.pieces, draft.plan.ok);
    this.renderCityConfirmBar();
  }

  private commitCityConfirm(): void {
    if (this.tool === "pier" && this.pierDraft) {
      const plan = this.pierDraft.plan;
      if (!plan.ok) {
        playSfx("reject");
        this.flash(plan.reason ?? "Hier kann kein Pier stehen.");
        return;
      }
      if (this.city.funds < plan.cost) {
        playSfx("reject");
        this.flash(`Zu wenig Geld (${plan.cost.toLocaleString("de-DE")} € nötig).`);
        return;
      }
      const pierKey = (p: SkatePiece) => `${p.k},${p.x},${p.z},${p.r},${p.c}`;
      const had = new Set((this.city.progress?.street ?? []).map(pierKey));
      const res = this.applyLocal({ type: "street", gone: [], fresh: plan.pieces }, true);
      const now = new Set((this.city.progress?.street ?? []).map(pierKey));
      const placed = plan.pieces.filter((p) => now.has(pierKey(p))).length;
      if (!res.ok || placed < plan.pieces.length) {
        // Verworfene Teile wieder entfernen, damit kein halber Pier stehen bleibt und nichts berechnet wird.
        const added = plan.pieces.filter((p) => now.has(pierKey(p)) && !had.has(pierKey(p)));
        if (added.length > 0) this.applyLocal({ type: "street", gone: added, fresh: [] }, true);
        playSfx("reject");
        this.flash(res.reason === "funds" ? `Zu wenig Geld (${plan.cost.toLocaleString("de-DE")} € nötig).` : "Pier konnte hier nicht gebaut werden.");
        return;
      }
      this.pierDraft = null;
      this.view.piers.setPreview(null, true);
      this.cityConfirmBar?.hide();
      playSound(buildSound("harbor"));
      this.flash(`Pier am Wellenstrand gebaut (${plan.lengthMetres} m)!`);
      return;
    }
    const anchor = this.cityPlacement.anchor;
    if (!anchor) return;
    const idx = cellIndex(this.city, anchor.x, anchor.y);

    if (this.liftPisteDraft) {
      this.buildLiftWithDraftPiste();
      return;
    }
    if (this.tool === "ski_lift") {
      const pair = this.liftPair;
      const problem = pair ? this.skiLiftProblem(pair.valley, pair.summit) : "Setz zuerst beide Stationen.";
      if (!pair || problem) {
        playSfx("reject");
        this.flash(problem!);
        return;
      }
      this.openLiftPisteDraft(pair.valley, pair.summit, this.liftModel);
      return;
    }

    const ok = this.canUse(idx) && !this.denied.has(idx) && this.city.funds >= this.cellCost(idx);
    const confirmed = this.cityPlacement.confirm(ok);
    if (!confirmed) {
      playSfx("reject");
      this.flash(this.rejectReason([idx]));
      return;
    }
    this.cityConfirmBar?.hide();
    this.stroke = [idx];
    this.commit(this.cityPlacement.rotatable ? confirmed.rot : undefined);
  }

  private renderCityConfirmBar(): void {
    if (this.tool === "pier" && this.pierDraft) {
      if (!this.cityConfirmBar) {
        this.cityConfirmBar = mountBuildConfirmBar(document.body, {
          id: "city-confirm",
          theme: "city",
          onConfirm: () => this.commitCityConfirm(),
          onCancel: () => this.cancelCityConfirm(),
          onRotate: () => this.rotateCityPreview(),
        onPart: (id) => {
          if (!this.pierDraft) return;
          const choice = PIER_HEIGHTS.find((h) => h.id === id);
          if (!choice) return;
          this.pierHeightC = choice.c;
          this.pierDraft.heightC = choice.c;
          this.pierDraft.plan = planPier(this.city, this.pierDraft.startX, this.pierDraft.startZ, this.pierDraft.endX, this.pierDraft.endZ, this.pierDraft.forcedDir, choice.c);
          this.view.piers.setPreview(this.pierDraft.plan.pieces, this.pierDraft.plan.ok);
          playSfx("click");
          this.renderCityConfirmBar();
        },
        });
      }
      const plan = this.pierDraft.plan;
      const ok = plan.ok && this.city.funds >= plan.cost;
      this.cityConfirmBar.update({
        ok,
        size: `${plan.lengthMetres} m`,
        name: "Pier am Wellenstrand",
        confirmLabel: `Bauen · ${plan.cost.toLocaleString("de-DE")} €`,
        line: !plan.ok
          ? (plan.reason ?? "Nur am Wellenstrand baubar.")
          : this.city.funds < plan.cost
            ? `Zu wenig Geld (${plan.cost.toLocaleString("de-DE")} € nötig).`
            : `Ziehen für Länge · ${window.matchMedia("(pointer: coarse)").matches ? "↻ dreht" : "R dreht"} · Höhe wählen · Stände & Riesenrad inklusive`,
        tone: ok ? "good" : "bad",
        canRotate: true,
        parts: PIER_HEIGHTS.map((h) => ({ id: h.id, name: h.name + " " + h.y.toFixed(1).replace(".", ",") + " m", active: this.pierDraft!.heightC === h.c })),
      });
      return;
    }
    if (this.liftPisteDraft) {
      this.showLiftDraftBar();
      return;
    }
    this.coachNow();
    const anchor = this.cityPlacement.anchor;
    if (!anchor || !isCityConfirmTool(this.tool)) {
      this.cityConfirmBar?.hide();
      return;
    }
    if (!this.cityConfirmBar) {
      this.cityConfirmBar = mountBuildConfirmBar(document.body, {
        id: "city-confirm",
        theme: "city",
        onConfirm: () => this.commitCityConfirm(),
        onCancel: () => this.cancelCityConfirm(),
        onRotate: () => this.rotateCityPreview(),
        onAlways: () => this.flash(BUILD_ASK_OFF),
        onPart: (id) => {
          if (this.pierDraft && PIER_HEIGHTS.some((h) => h.id === id)) {
            const choice = PIER_HEIGHTS.find((h) => h.id === id)!;
            this.pierHeightC = choice.c;
            this.pierDraft.heightC = choice.c;
            this.pierDraft.plan = planPier(this.city, this.pierDraft.startX, this.pierDraft.startZ, this.pierDraft.endX, this.pierDraft.endZ, this.pierDraft.forcedDir, choice.c);
            this.view.piers.setPreview(this.pierDraft.plan.pieces, this.pierDraft.plan.ok);
            playSfx("click");
            this.renderCityConfirmBar();
            return;
          }
          if (id !== "snap") {
            this.pickLiftEnd(id === "summit" ? "summit" : "valley");
            return;
          }
          this.funparkSnap = !this.funparkSnap;
          localStorage.setItem("cityline.funparkSnap", this.funparkSnap ? "1" : "0");
          playSfx("click");
          this.refreshPreview();
          this.renderCityConfirmBar();
        },
        onChoice: (id) => {
          this.liftModel = LIFT_MODELS[id] ? id : 0;
          // A bigger station may need another place beside the intermediate one
          if (this.liftBranch && this.liftPair) this.aimBranch(this.liftPair[this.liftEnd]);
          playSfx("click");
          this.refreshPreview();
          this.renderCityConfirmBar();
        },
        bottomOffset: () => {
          const rail = document.querySelector<HTMLElement>("#rail");
          if (rail && rail.offsetParent) {
            const top = rail.getBoundingClientRect().top;
            if (top > 0 && top < window.innerHeight) return window.innerHeight - top + 10;
          }
          const dock = document.querySelector<HTMLElement>("#dock");
          if (dock && dock.offsetParent) {
            const top = dock.getBoundingClientRect().top;
            if (top > 0 && top < window.innerHeight) return window.innerHeight - top + 10;
          }
          return 120;
        },
      });
    }
    const idx = cellIndex(this.city, anchor.x, anchor.y);
    if (this.tool === "ski_lift") {
      const pair = this.liftPair;
      if (!pair) {
        const free = this.liftBranch !== null || this.canPlaceSkiStation(idx);
        this.cityConfirmBar.update({
          ok: false,
          size: "1/2",
          name: "Liftanlage",
          confirmLabel: this.liftBranch ? "Ziel fehlt" : free ? "Zweite Station fehlt" : "Hier geht es nicht",
          line: this.liftBranch
            ? `Der neue Lift startet an der Zwischenstation von „${liftLabel(this.city, this.liftBranch.lift)}“. Tippe jetzt auf sein Ziel.`
            : free
            ? "Erste Station steht. Tippe jetzt dorthin, wo die zweite stehen soll, weiter oben oder unten."
            : "Eine Station braucht ein freies Landfeld (kein Wasser, Strand, Straße oder Haus). Tippe woandershin.",
          tone: free ? "good" : "bad",
          canRotate: false,
        });
        return;
      }
      const problem = this.skiLiftProblem(pair.valley, pair.summit);
      const span = validateSkiLiftSpan(this.city, pair.valley, pair.summit);
      this.cityConfirmBar.update({
        ok: problem === null,
        size: `${Math.round(Math.abs(span.gain))} m`,
        name: "Liftanlage",
        confirmLabel: `Lift bauen · ${LIFT_MODELS[this.liftModel]!.cost.toLocaleString("de-DE")} €`,
        line: problem ?? (this.liftBranch ? `${Math.round(span.span)} m Fahrt ab der Zwischenstation. Ziel ziehen oder neu tippen.` : `${Math.round(span.span)} m Fahrt. Stationen ziehen oder neu tippen.`),
        tone: problem === null ? "good" : "bad",
        canRotate: false,
        ...(this.liftBranch ? {} : { parts: [
          { id: "valley", name: "Talstation", active: this.liftEnd === "valley" },
          { id: "summit", name: "Gipfelstation", active: this.liftEnd === "summit" },
        ] }),
        choices: LIFT_MODELS.map((m) => ({ id: m.id, name: m.name, note: m.note, picture: `lift_${m.id}`, active: m.id === this.liftModel })),
      });
      return;
    }
    const cost = this.cellCost(idx);
    const bInfo = BUILDINGS[this.tool as keyof typeof BUILDINGS];
    const sKind = SERVICES[this.tool];
    const sInfo = sKind ? serviceInfo(sKind) : null;
    const woodNeed = bInfo?.woodCost ?? sInfo?.woodCost ?? 0;
    const woodMissing = woodNeed > 0 && (this.city.wood ?? 0) < woodNeed;
    const fundsMissing = cost > 0 && this.city.funds < cost;
    const canPlaceHere = this.canUse(idx) && !this.denied.has(idx);
    const own = this.ownTool >= 0 ? this.ownHomeOffer() : null;
    const ok = canPlaceHere && !fundsMissing && !woodMissing && !own?.problem;

    let reason = "";
    if (!canPlaceHere) reason = this.rejectReason([idx]);
    else if (own?.problem) reason = own.problem;
    else if (woodMissing) reason = "Noch " + Math.max(1, woodNeed - Math.floor(this.city.wood ?? 0)) + " Holz nötig.";
    else if (fundsMissing) reason = "Zu wenig Geld (" + cost.toLocaleString("de-DE") + " € nötig).";

    const dirLabels = ["Süd", "Ost", "Nord", "West"];
    const park = sKind && isFunparkService(sKind) ? this.funparkDraft(idx, sKind) : null;
    const dirNote = park ? (park.snapped ? " · Schließt ans nächste Stück an" : "") : this.cityPlacement.rotatable ? " · Ausrichtung: " + dirLabels[this.cityPlacement.rot] : "";
    const hint = ok && !park && !own && !isDeco(sKind) && !this.ghostSupplied(idx) && !isPlant(sKind) && this.tool !== "water" && this.tool !== "lamp"
      ? "Noch ohne Strom/Wasser" + dirNote
      : "";
    const size = sKind === ServiceKind.Tierpark || sKind === ServiceKind.Seaworld ? "3×3" : sKind === ServiceKind.Airport ? "3×2" : sKind === ServiceKind.Skatepark ? "4×4" : "1×1";
    const costSuffix = cost > 0 ? " · " + cost.toLocaleString("de-DE") + " €" : "";
    const woodSuffix = woodNeed > 0 ? " · " + woodNeed + " Holz" : "";

    this.cityConfirmBar.update({
      ok,
      size,
      name: this.toolLabel(),
      ...(own ? { asks: true } : {}),
      confirmLabel: own ? own.label : "Bauen" + costSuffix + woodSuffix,
      line: reason || hint || ("Passt" + dirNote + (isSpread(sKind) ? ". Ziehen baut mehrere auf einmal." : ". Woanders tippen verschiebt die Vorschau.")),
      tone: reason ? "bad" : hint ? "warn" : "good",
      canRotate: this.cityPlacement.rotatable,
      ...(park && sKind !== ServiceKind.FunparkPipe ? { parts: [{ id: "snap", name: this.funparkSnap ? "Einrasten: an" : "Einrasten: aus", active: this.funparkSnap }] } : {}),
    });
    this.keepPlotInSight(idx);
  }

  /** Paint one building: the card takes the place of the inspector, the camera comes close. */
  private openLook(cell: number): void {
    if (this.playing && canStyleRoad(this.city, cell)) {
      this.focus = null;
      this.selected = -1;
      this.hud.hideInspect();
      document.body.dataset.looks = "on";
      playSfx("click");
      this.roadCard.show(cell);
      if (this.camera.walking) return;
      // The street moves into the part of the picture that stays free
      const at = cellCoords(this.city, cell);
      const { x, z } = cellToWorld(this.city, at.x, at.y);
      const card = this.roadCard.bounds();
      const free = { left: -0.8, right: 0.8, bottom: -0.6, top: 0.6 };
      if (card.width > window.innerWidth * 0.6) free.bottom = 1.1 - (card.top / window.innerHeight) * 2;
      else if (card.left > window.innerWidth / 2) free.right = (card.left / window.innerWidth) * 2 - 1.1;
      else free.bottom = 1.1 - (card.top / window.innerHeight) * 2;
      const y = streetY(this.city, x, z);
      this.camera.frame([-12, 12].flatMap((dx) => [-12, 12].map((dz) => new THREE.Vector3(x + dx, y, z + dz))), free, Math.min(90, this.camera.distance), Math.min(this.camera.polar, 0.95));
      return;
    }
    if (!this.playing || !canLook(this.city, cell)) return;
    const own = this.homeAt(cell);
    const model = own ? null : modelForZone(this.city.zones[cell], this.city.levels[cell], cell, this.city);
    const base = model ? baseKey(model.key) : "";
    this.focus = null;
    this.selected = -1;
      this.view.setSnowCannonRadius(null, null);
    this.hud.hideInspect();
    document.body.dataset.looks = "on";
    if (document.pointerLockElement) document.exitPointerLock();
    playSfx("click");
    const zone = this.city.zones[cell];
    this.lookCard.show({
      cell,
      title: own ? homeTitle(own, this.profileId) : zone === Zone.Residential ? "Wohnhaus" : zone === Zone.Commercial ? "Laden" : "Betrieb",
      forms: model ? Array.from({ length: variantCount(base) }, (_, i) => formName(base, i)) : [],
      form: model ? Number(model.key.split("~")[1] ?? 0) : 0,
      roof: own ? canPaintRoof(["ownBungalow", "ownBeach", "ownChalet", "ownTown", "ownVilla"][own.kind]!) : true,
    });
    if (this.camera.walking) return;
    const at = cellCoords(this.city, cell);
    const { x, z } = cellToWorld(this.city, at.x, at.y);
    const y = sampleLiveTerrainHeight(this.city, x, z);
    const card = this.lookCard.bounds();
    const free = { left: -0.75, right: 0.75, bottom: -0.7, top: 0.7 };
    if (card.width > window.innerWidth * 0.6) free.bottom = 1.1 - (card.top / window.innerHeight) * 2;
    else free.right = (card.left / window.innerWidth) * 2 - 1.15;
    const rot = cityBuildingRot(this.city, cell) ?? defaultCityBuildingRot(this.city, cell);
    this.camera.azimuth = cityRotYaw(rot) + 0.5;
    const tall = (model?.height ?? 8) + 1;
    this.camera.frame([-4.5, 4.5].flatMap((dx) => [-4, 4].flatMap((dz) => [0, tall].map((up) => new THREE.Vector3(x + dx, y + up, z + dz)))), free, 40, 1.02);
  }

  /** The same kind of building close by, the nearest first. */
  private lookNeighbours(cell: number): number[] {
    const { x, y } = cellCoords(this.city, cell);
    const list: { cell: number; far: number }[] = [];
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
      if ((!dx && !dy) || !inBounds(this.city, x + dx, y + dy)) continue;
      const other = cellIndex(this.city, x + dx, y + dy);
      if (this.city.zones[other] === this.city.zones[cell] && this.city.zones[other] !== Zone.None && canLook(this.city, other)) list.push({ cell: other, far: Math.hypot(dx, dy) });
    }
    return list.sort((a, b) => a.far - b.far).slice(0, LOOK_CELLS_MAX).map((entry) => entry.cell);
  }

  /** The build tool that makes what is inspected right now. */
  private have: { city: CityState; revision: number; cells: Map<ToolId, number[]> } | null = null;
  /** Where each kind of building stands. Counted once per change of the city, and only when somebody looks. */
  private buildingCells(): Map<ToolId, number[]> {
    const { city } = this;
    if (this.have?.city === city && this.have.revision === city.revision) return this.have.cells;
    const tools = new Map((Object.keys(SERVICES) as ToolId[]).map((tool) => [SERVICES[tool] as number, tool]).reverse() as [number, ToolId][]);
    const zoned = Object.values(BUILDINGS).sort((a, b) => b.level - a.level);
    const cells = new Map<ToolId, number[]>();
    for (let cell = 0; cell < city.levels.length; cell += 1) {
      const service = city.services[cell]!;
      const level = city.levels[cell]!;
      if (!service && !level) continue;
      const tool = service ? tools.get(service) : zoned.find((kind) => kind.zone === city.zones[cell] && kind.level <= level)?.id;
      if (!tool) continue;
      const list = cells.get(tool);
      if (list) list.push(cell);
      else cells.set(tool, [cell]);
    }
    this.have = { city, revision: city.revision, cells };
    return cells;
  }
  private haveShown: Map<ToolId, number[]> | null = null;
  private paintHave(): void {
    if (document.body.dataset.menu !== "open") return;
    const cells = this.buildingCells();
    if (cells === this.haveShown) return;
    this.haveShown = cells;
    this.hud.setHave((tool) => cells.get(tool)?.length ?? 0);
  }
  private haveNext = new Map<ToolId, number>();
  /** To the next one of this kind, around and around. */
  private goToBuilding(tool: ToolId): void {
    const cells = this.buildingCells().get(tool);
    if (!cells?.length) return;
    const n = (this.haveNext.get(tool) ?? -1) + 1;
    this.haveNext.set(tool, n % cells.length);
    const at = cellCoords(this.city, cells[n % cells.length]!);
    const { x, z } = cellToWorld(this.city, at.x, at.y);
    if (!this.looksFromAbove) this.exitSpecialModes({ closePark: true });
    this.camera.focusNear(x, z, 62, 1);
    playSfx("click");
  }

  private inspectedTool(): ToolId | null {
    const cell = this.selected;
    if (this.focus !== "cell" || cell < 0) return null;
    const service = this.city.services[cell];
    if (service) return (Object.keys(SERVICES) as ToolId[]).find((tool) => SERVICES[tool] === service) ?? null;
    const level = this.city.levels[cell]!;
    if (level > 0) {
      const kinds = Object.values(BUILDINGS).filter((kind) => kind.zone === this.city.zones[cell]).sort((a, b) => b.level - a.level);
      return (kinds.find((kind) => kind.level <= level) ?? kinds.at(-1))?.id ?? null;
    }
    if (isRoad(this.city, cell)) return isDirt(this.city, cell) ? "dirt" : isAvenue(this.city, cell) ? "avenue" : "road";
    return null;
  }

  /** Straight into build mode with the same object, turned the same way. */
  private buildAgain(): void {
    const tool = this.inspectedTool();
    if (!tool) return;
    const turn = this.city.progress?.buildingRot?.[this.selected] ?? 0;
    playSfx("click");
    this.focus = null;
    this.selected = -1;
    this.view.setSnowCannonRadius(null, null);
    this.hud.hideInspect();
    this.hud.setMenuOpen(true);
    this.setTool(tool);
    this.cityPlacement.setTool(isCityToolRotatable(tool), turn);
  }

  /** 0.198 / 0.200: Rotate the currently inspected city building 90° clockwise and close the inspector overlay. */
  private rotateInspectedBuilding(): void {
    if (this.focus !== "cell" || this.selected < 0) return;
    if (!canRotateCityCell(this.city, this.selected)) return;
    playSfx("click");
    this.applyLocal({ type: "rotate", index: this.selected });
    this.focus = null;
    this.selected = -1;
      this.view.setSnowCannonRadius(null, null);
    this.hud.hideInspect();
  }

  /** Drop what follows the pointer. A building waiting for its "Bauen" stays where it was put, also after zooming with two fingers. */
  private clearPreview(): void {
    this.stroke = [];
    if (this.cityPlacement.hasPending && isCityConfirmTool(this.tool)) this.refreshPreview();
    else this.view.setPreview(this.city, [], []);
  }

  private cancelStroke(announce: boolean): void {
    this.building = false;
    this.anchor = null;
    this.painted.clear();
    this.erasing = false;
    this.lockSig = "";
    this.clearPreview();
    if (this.tool === "fill") this.updateBuildModeBar();
    if (this.mode === "multi") this.socket?.emit("unlock");
    if (announce) this.flash("Bau abgebrochen.");
  }

  private syncLock(): void {
    if (this.mode !== "multi" || !this.socket) return;
    const signature = this.stroke.join(",");
    if (signature === this.lockSig) return;
    this.lockSig = signature;
    this.socket.emit("lock", { cells: this.stroke });
  }

  /** Visiting by boat and not allowed to build yet. */
  private guest = false;
  /** The own city to sail back to. */
  private homePort: string | null = null;
  private asked = false;

  private async otherIslands(): Promise<OtherIsland[]> {
    const rooms = await fetch(apiUrl("/api/rooms"), { cache: "no-store" }).then((answer) => answer.json() as Promise<RoomListEntry[]>);
    this.lastRoomCodes = rooms.map((room) => room.code);
    return rooms
      .filter((room) => room.code !== this.activeCityId && !readyTown(room.code) && (room.population > 0 || room.players > 0))
      .sort((a, b) => b.players - a.players || (b.savedAt ?? "").localeCompare(a.savedAt ?? ""))
      .slice(0, 12)
      .map((room) => ({
        code: room.code, name: room.name ?? room.code,
        note: room.players > 0 ? `Gerade ${room.players} da` : `${room.population.toLocaleString("de-DE")} Einwohner`,
        ...(room.thumb ? { image: apiUrl(room.thumb) } : {}),
      }));
  }

  private lookedFrom = "";
  /** Once per visit and only when the city has settled: what lies on the horizon. */
  private lookAround(): void {
    const code = this.activeCityId;
    if (this.mode !== "multi" || !code || this.lookedFrom === code) return;
    this.lookedFrom = code;
    this.view.farIsles.clear();
    if (isLevelRoom(code)) return;
    window.setTimeout(() => {
      const here = (): boolean => this.mode === "multi" && this.activeCityId === code;
      if (!here()) return;
      void this.otherIslands().then(async (others) => {
        const found = await Promise.all(others.slice(0, 3).map(async ({ code: id, name }) => {
          const answer = await fetch(apiUrl(`/api/isle/${encodeURIComponent(id)}`));
          const outline = answer.ok ? cleanIsle(await answer.json()) : null;
          return outline && { code: id, name, outline };
        }));
        if (here()) this.view.farIsles.show(found.filter((isle) => isle !== null), Math.max(this.city.width, this.city.height) * 5);
      }).catch(() => undefined);
    }, 5000);
  }

  private async marketOffers(): Promise<MarketOffer[]> {
    const answer = await fetch(apiUrl("/api/market"), { cache: "no-store" });
    if (!answer.ok) throw new Error(`market ${answer.status}`);
    return cleanMarket(((await answer.json()) as { offers?: unknown }).offers);
  }
  private marketAnswer: ((answer: { ok: boolean; why?: string }) => void) | null = null;
  private marketMove(move: MarketMove): Promise<{ ok: boolean; why?: string }> {
    const { socket } = this;
    if (this.mode !== "multi" || !socket?.connected) return Promise.resolve({ ok: false, why: "Gerade keine Verbindung." });
    return new Promise((done) => {
      const late = window.setTimeout(() => this.marketAnswer?.({ ok: false, why: "Keine Antwort vom Markt." }), 8000);
      this.marketAnswer = (answer) => {
        window.clearTimeout(late);
        this.marketAnswer = null;
        done(answer);
      };
      socket.emit("market", move);
    });
  }
  /** An offer of this city was taken: the price waits at the market. */
  private noteSold(offer: { id: string; sold: string }): void {
    this.bell.add({ key: `market-${offer.id}`, icon: "friend", title: `${offer.sold} hat dein Angebot angenommen`, text: "Hol die Ware auf der Seekarte am Markt ab.", open: () => undefined });
  }

  private houseBoard: HouseBoardView | null = null;
  /** The home to step into once the other city is there. */
  private pendingHouse = -1;
  private openHouseBoard(): void {
    (this.houseBoard ??= new HouseBoardView({
      load: async () => {
        const answer = await fetch(apiUrl("/api/houses"), { cache: "no-store" });
        if (!answer.ok) throw new Error(`houses ${answer.status}`);
        return cleanBoard(await answer.json());
      },
      visit: ({ code, cell }) => {
        if (this.mode === "multi" && code === this.activeCityId) this.enterHome(this.homeAt(cell));
        else this.sailTo(code, cell);
      },
    })).show();
  }
  private gotHeart({ cell, n, on, from, full }: { cell?: unknown; n?: unknown; on?: unknown; from?: unknown; full?: unknown }): void {
    if (full === true) return this.flash("Für heute hast du alle Herzen verteilt.");
    if (!Number.isInteger(cell) || !Number.isInteger(n)) return;
    this.homeView?.hearts(cell as number, n as number, on === true);
    if (typeof from === "string") this.bell.add({ key: `heart-${cell as number}-${from}`, icon: "friend", title: `${from} gibt deinem Zuhause ein Herz`, text: `Heute sind es ${heartsText(n as number)}.`, open: () => this.openHouseBoard() });
  }

  private sailTo(code: string, house = -1): void {
    if (this.lobbyBusy) return;
    this.persistActiveCity(undefined, true);
    const home = this.homePort ?? this.activeCityId;
    if (code === home) return this.sailHome();
    if (!this.homePort && !this.guest && home) this.packStore();
    this.pendingVoyageId = code;
    if (!this.beginLobbyLoad(code)) return;
    playSfx("splash");
    // Whoever built there before needs no new permission
    this.join(code, this.hud.playerName(), undefined, loadCitySlot(code, localStorage) === null);
    this.homePort = home;
    this.pendingHouse = house;
    this.arriveByBoat = house < 0;
  }

  private sailHome(): void {
    const home = this.homePort;
    closeIsleCard();
    if (!home) return this.openLobby();
    this.persistActiveCity(undefined, true);
    playSfx("splash");
    void this.openCoopCity(home);
  }

  // ---------------------------------------------------------------- islands of computer people
  private isles: IsleBook | null = null;
  /** What the own store held when the boat left, so that trading works over there. */
  private homeStore: CityState | null = null;
  private errandAt = 0;
  private readonly errandBest = new Map<string, number>();
  private errandFrom: { x: number; z: number } | null = null;

  /** While away it stays the map of the own city. */
  private isleBook(): IsleBook {
    const seed = this.guest ? this.isles?.home ?? 0 : this.city.gen?.seed ?? 1;
    return this.isles?.home === seed ? this.isles : (this.isles = new IsleBook(seed, localStorage));
  }
  private packStore(): void {
    const { gen, funds, wood, ore, progress } = this.city;
    this.isleBook();
    this.homeStore = { gen, funds, wood, ore, progress: structuredClone(progress) } as unknown as CityState;
  }
  private cargoKey(): string { return `cityline.cargo.${this.homePort ?? this.activeCityId ?? ""}`; }
  private loadCargo(day: number, deal: number): number | null {
    if (!this.homeStore || !applyBarter(this.homeStore, day, deal)) return null;
    try {
      const list = JSON.parse(localStorage.getItem(this.cargoKey()) ?? "[]") as unknown[];
      localStorage.setItem(this.cargoKey(), JSON.stringify([...list, { day, deal }]));
    } catch {
      return null;
    }
    this.isleBook().favour(Math.floor(deal / DEALS_A_DAY));
    return 0;
  }
  /** Back home: what was swapped over there goes into the store. */
  private unloadCargo(): void {
    if (this.guest || this.homePort || !localStorage.getItem(this.cargoKey())) return;
    let list: { day: number; deal: number }[] = [];
    try { list = JSON.parse(localStorage.getItem(this.cargoKey())!) as typeof list; } catch { /* unreadable: nothing on board */ }
    localStorage.removeItem(this.cargoKey());
    const got: string[] = [];
    for (const { day, deal } of Array.isArray(list) ? list : []) {
      const swap = Number.isInteger(day) && Number.isInteger(deal) ? dealAt(this.city, day, deal) : undefined;
      if (!swap || !this.applyLocal({ type: "barter", day, deal }).ok) continue;
      if (swap.get.good !== "taler") got.push(goodsText(swap.get as Parameters<typeof goodsText>[0]));
      else {
        const paid = wallet.earn("goal", swap.get.n);
        if (paid > 0) got.push(`${paid} Taler`);
      }
    }
    if (got.length) {
      playSfx("cash");
      this.flash(`Ladung ist da: ${got.join(", ")}.`);
    }
  }

  private openIsleCard(): void {
    const spec = parseIsle(this.room);
    if (!spec) return;
    const book = this.isleBook();
    const isle = book.at(spec);
    playSfx("toggle");
    showIsleCard({
      name: isleName(spec), title: ISLE_SIZES[spec.size].title,
      grown: spec.size === "w" ? "Hier ist alles Natur." : spec.stage >= ISLE_STAGES ? "Sie ist ausgewachsen." : `Sie wächst mit jedem Tag, mit Handel und mit erledigten Aufträgen (Stufe ${spec.stage} von ${ISLE_STAGES}).`,
      trade: spec.size === "w" ? null : () => this.ensureVoyage().stall.show(true, "", { seed: spec.seed, name: isleName(spec) }),
      errands: book.errands(isle.seed).map((one, k) => ({ ...one, now: this.errandBest.get(`${spec.seed}:${k}`) ?? 0 })),
      start: ({ sport }) => this.meet({ kind: ({ foot: "here", bike: "pitbike" } as Partial<Record<Errand["sport"], AskKind>>)[sport] ?? (sport as AskKind), x: this.camera.target.x, z: this.camera.target.z, cell: -1, id: "", name: "", text: "", code: this.room, city: "", here: true }),
    });
  }

  private stepErrands(time: number): void {
    if (time - this.errandAt < 500) return;
    this.errandAt = time;
    const spec = this.mode === "multi" && this.cityReady ? parseIsle(this.room) : null;
    if (!spec) return void (this.errandFrom = null);
    const now = this.meetNow();
    const foot = now === "here" && this.walk.active;
    const moved = foot && this.errandFrom ? Math.hypot(this.walk.x - this.errandFrom.x, this.walk.z - this.errandFrom.z) : 0;
    this.errandFrom = foot ? { x: this.walk.x, z: this.walk.z } : null;
    const book = this.isleBook();
    book.at(spec);
    book.errands(spec.seed).forEach(({ errand, done }, k) => {
      if (done) return;
      const key = `${spec.seed}:${k}`;
      const best = this.errandBest.get(key) ?? 0;
      const value = errand.sport === "foot" ? best + (moved < 12 ? moved : 0) : now === (errand.sport === "bike" ? "pitbike" : errand.sport) ? Math.max(best, sportGoals.total) : best;
      if (value === best) return;
      this.errandBest.set(key, value);
      if (value < errand.need || !book.finish(spec.seed, k)) return;
      const paid = wallet.earn("goal", errand.pay);
      playSfx("goal");
      coopSays(isleName(spec), `Auftrag erledigt! ${paid > 0 ? `+${paid} Taler` : "Vielen Dank!"}`, () => this.openIsleCard());
    });
  }

  private askerId = "";
  private paintGuestBar(): void {
    const asker = this.netPeers.find((player) => player.id === this.askerId && player.guest);
    const isle = this.mode === "multi" ? parseIsle(this.room) : null;
    if (isle) {
      const boat = this.boatVisit?.spot && !this.waterRide.active && !this.boatVisit.hopping ? [{ label: "Ins Boot", act: () => this.boardAgain() }] : [];
      return showGuestBar(`${isleName(isle)} · ${ISLE_SIZES[isle.size].title}`, [{ label: isle.size === "w" ? "Aufträge" : "Aufträge und Handel", main: true, act: () => this.openIsleCard() }, ...boat, { label: "Nach Hause", act: () => this.sailHome() }]);
    }
    if (this.mode !== "multi") showGuestBar("");
    else if (!this.guest && asker) showGuestBar(`${asker.name} ist zu Besuch und möchte mitbauen.`, [
      { label: "Erlauben", main: true, act: () => this.letBuild(asker.id) },
      { label: "Nicht jetzt", act: () => { this.askerId = ""; this.paintGuestBar(); } },
    ]);
    else if (this.homePort && this.homePort !== this.room) {
      const home = { label: "Nach Hause", act: () => this.sailHome() };
      const boat = this.boatVisit?.spot && !this.waterRide.active && !this.boatVisit.hopping ? [{ label: "Ins Boot", act: () => this.boardAgain() }] : [];
      if (!this.guest) return showGuestBar("", [...boat, home]);
      const host = this.netPeers.some((player) => !player.guest && !this.isSelfPlayer(player.id));
      showGuestBar(!host ? "Du bist zu Gast. Gerade ist niemand da, der dir das Mitbauen erlauben kann." : this.asked ? "Du hast gefragt, ob du mitbauen darfst." : "Du bist zu Gast. Schau dich um, oder frag, ob du mitbauen darfst.", [
        ...(host && !this.asked ? [{ label: "Fragen", main: true, act: () => { this.asked = true; this.socket?.emit("askBuild"); this.paintGuestBar(); } }] : []), ...boat, home,
      ]);
    } else showGuestBar("");
  }

  /** On somebody else's island, come over by boat. */
  private get visiting(): boolean {
    return this.mode === "multi" && this.homePort !== null && this.homePort !== this.room;
  }

  private boardAgain(): void {
    const { spot } = this.boatVisit;
    if (spot) this.startWaterRide("boat", { ...spot }, spot.yaw);
  }

  private letBuild(id: string, on = true): void {
    this.socket?.emit("letBuild", { id, on });
    playSfx("click");
  }

  private join(room: string, name: string, level?: number, guest = false): void {
    this.leaveSocket();
    this.guest = guest;
    this.homePort = null;
    this.pendingHouse = -1;
    this.arriveByBoat = false;
    this.asked = false;
    const known = visitOf(this.profileId, room);
    guest = known === "guest" || (guest && known !== "helper");
    this.askerId = "";
    if (this.peerPresence.snapshot.length > 0 || this.netPeers.length > 0 || this.peers.length > 0) this.clearRemotePresence();
    this.view.peerFigures.keep(new Set(this.demoBuddy.enabled ? [DEMO_BUDDY_ID] : []));
    this.guest = guest;
    this.joinIntent = { room, name, level, guest, helper: known === "helper" };
    const socket = openRoomSocket(socketUrl());
    this.socket = socket;
    socket.on("connect", () => {
      if (!this.joinIntent) return;
      socket.emit("join", {
        room: this.joinIntent.room,
        name: this.joinIntent.name,
        level: this.joinIntent.level,
        guest: this.joinIntent.guest,
        helper: this.joinIntent.helper,
        clientId: this.clientId,
        profileId: this.profileId ?? undefined,
        patches: true,
        avatar: this.ownAvatar(),
      });
    });
    socket.on("connect_error", () => this.flash(isDevServer ? "Server nicht erreichbar. Starte ihn auf Port 8787." : "Server nicht erreichbar. Versuch es gleich noch einmal."));
    socket.on("disconnect", (reason) => {
      if (!this.joinIntent || reason === "io client disconnect") return;
      this.clearRemotePresence();
      this.flash("Verbindung unterbrochen. Verbinde neu…");
      setNetLost(true, () => { if (this.socket === socket && !socket.connected) socket.connect(); });
    });
    socket.on("replaced", () => {
      this.joinIntent = null;
      this.flash("Dieser Platz wird in einem anderen Fenster genutzt.");
      this.leave();
    });
    socket.on("joinError", (payload: { reason?: string }) => {
      if (payload.reason === "room_full" && this.joinIntent && this.joinRetries < 6) {
        this.joinRetries += 1;
        window.setTimeout(() => {
          if (this.socket === socket && this.joinIntent && socket.connected) {
            socket.emit("join", {
              room: this.joinIntent.room,
              name: this.joinIntent.name,
              level: this.joinIntent.level,
              guest: this.joinIntent.guest,
        helper: this.joinIntent.helper,
              clientId: this.clientId,
              profileId: this.profileId ?? undefined,
              patches: true,
              avatar: this.ownAvatar(),
            });
          }
        }, 350);
        return;
      }
      this.joinIntent = null;
      this.leaveSocket();
      this.endLobbyLoad(REASONS[payload.reason ?? ""] ?? "Beitritt abgelehnt.");
    });
    socket.on("welcome", (payload: WelcomePayload) => {
      this.joinRetries = 0;
      setNetLost(false);
      void checkForUpdate();
      this.mode = "multi";
      this.playerId = payload.playerId;
      this.room = payload.room;
      this.stormNetLoading = true;
      this.stormFlight = null;
      // What the room has set comes right after this
      if (!isPlainTune(devTune())) this.useTune(plainTune());
      this.playing = true;
      this.hud.setJoined(true);
      this.endLobbyLoad();
      this.hud.setLobby(false);
      this.hud.setLobbyBackVisible(true);
      this.hud.setRoomName(payload.room);
      this.startArrival(payload.room);
      if (payload.level) {
        this.enterLevel(payload.level, `Koop Level ${payload.level} · ${payload.room}`);
      } else {
        this.clearLevel();
        this.activeCityId = payload.room;
        // Sold while nobody was here
        void this.marketOffers().then((offers) => { for (const offer of offers) if (offer.sold && offer.code === this.activeCityId) this.noteSold({ id: offer.id, sold: offer.sold }); }, () => undefined);
        this.cityReady = false;
        if (!this.guest) this.seedRoomFromLocal(payload);
        // From now on the server owns this city; a local copy is only a fork of it.
        if (!this.guest) markCoopJoined(payload.room, localStorage);
        this.hud.setMode(`Koop · ${payload.room}`);
        this.lastSave = performance.now();
      }
      this.playerSlot = payload.slot ?? 0;
      // A new welcome starts a new connection: nothing of the previous one carries over.
      this.clearRemotePresence();
      this.figureOut = false;
      this.presenceHeartbeatAt = performance.now();
      this.applyNetPlayers(payload.players);
      // Back after a connection gap: take the seat on the water again
      if (this.wakeboardRide.active && !this.wakeboardRide.onCable) socket.emit("wakeSeat", { role: this.wakeboardRide.state.role });
      this.loadChat(payload.chat);
      this.rememberWorker(false);
      this.beginSession(Boolean(payload.level));
      this.flash(payload.level ? "Level-Koop verbunden. Ihr baut an derselben Aufgabe." : "Deine Stadt ist bereit.");
      if (!payload.level) {
        // After the first frame the city is painted — publish a lobby shot for “Jetzt online”.
        window.setTimeout(() => this.publishRoomThumb(), 700);
      }
    });
    socket.on("state", (payload: StatePayload) => {
      if (this.mode !== "multi") return;
      const cells = this.receiveCells(payload);
      if (!cells) {
        socket.emit("resync");
        return;
      }
      const show = (): void => {
        writeCity(this.city, cells, payload.meta);
        this.receiveStormDamage();
        this.restoreHuntingProgress();
        this.cityReady = true;
        applyRoomClock(payload.clock);
        if (payload.level) this.applyLevelSync(payload.level);
        this.publish(payload.meta);
        this.followSkatepark();
        this.lookAround();
        if (this.pendingHouse >= 0) {
          const cell = this.pendingHouse;
          this.pendingHouse = -1;
          window.setTimeout(() => { if (this.visiting && this.looksFromAbove) this.enterHome(this.homeAt(cell)); }, 60);
        }
        window.setTimeout(() => this.unloadCargo(), 1500);
        const meet = this.pendingMeet;
        this.pendingMeet = null;
        if (meet && meet.code === this.room) {
          this.arriveByBoat = false;
          window.setTimeout(() => { if (this.mode === "multi") this.meet(meet); }, 60);
        }
        if (this.arriveByBoat) {
          this.arriveByBoat = false;
          window.setTimeout(() => { if (this.visiting && this.looksFromAbove) this.startVisit(); }, 60);
        }
      };
      // Every stroke of a terrain brush comes back as a whole city: the newest one is enough, once the finger is up
      if (this.tfDragging || this.heldState) this.holdState(() => this.socket === socket && this.mode === "multi" && show());
      else show();
    });
    socket.on("speed", (payload: SpeedClock) => applyRoomClock(payload, true));
    socket.on("friends", (payload: { list?: unknown } | null) => { if (Array.isArray(payload?.list)) this.online = (payload.list as FriendOnline[]).filter((one) => typeof one?.id === "string" && typeof one.name === "string"); });
    socket.on("ask", (payload: unknown) => this.gotAsk(payload));
    socket.on("askDone", (payload: { ok?: unknown; why?: unknown } | null) => {
      if (payload?.ok !== true) this.flash(payload?.why === "fast" ? "Kurz warten, dann geht es wieder." : "Diese Person ist gerade nicht mehr da.");
    });
    socket.on("players", (payload: { players: PublicPlayer[] }) => this.applyNetPlayers(payload.players));
    socket.on("heart", (payload: unknown) => { if (payload && typeof payload === "object") this.gotHeart(payload); });
    socket.on("market", (payload: { ok?: unknown; why?: unknown; sold?: unknown; id?: unknown } | null) => {
      if (typeof payload?.sold === "string" && typeof payload.id === "string") this.noteSold({ id: payload.id, sold: payload.sold.slice(0, 40) });
      else this.marketAnswer?.({ ok: payload?.ok === true, ...(typeof payload?.why === "string" ? { why: payload.why } : {}) });
    });
    socket.on("guestAsks", (payload: { id?: unknown; name?: unknown }) => {
      if (typeof payload?.id !== "string") return;
      this.askerId = payload.id;
      this.paintGuestBar();
      this.bell.add({ key: `guest-${payload.id}`, icon: "friend", title: `${String(payload.name ?? "Gast").slice(0, 24)} möchte mitbauen`, text: "Unter „Spieler“ kannst du es erlauben", open: () => this.setRosterOpen(true) });
    });
    socket.on("chat", (payload: unknown) => {
      const message = parseChatMessage(payload);
      if (message) this.receiveChat(message, false);
    });
    socket.on("peer", (payload: unknown) => {
      const p = payload as { playerId?: unknown; name?: unknown } | null;
      if (typeof p?.playerId === "string") {
        if (this.isDuplicatePresence(p.playerId, typeof p.name === "string" ? p.name : undefined)) return;
        this.notePeerActivity(p.playerId);
      }
      this.receivePeer(payload);
    });
    socket.on("mine", (payload: unknown) => {
      const id = (payload as { playerId?: unknown } | null)?.playerId;
      if (typeof id === "string" && this.hidesRemotePresence(id)) return;
      if (typeof id === "string") this.notePeerActivity(id);
      this.receiveMine(payload);
    });
    socket.on("dive", (payload: unknown) => {
      const id = (payload as { playerId?: unknown } | null)?.playerId;
      if (typeof id === "string" && this.hidesRemotePresence(id)) return;
      if (typeof id === "string") this.notePeerActivity(id);
      this.receiveDive(payload);
    });
    socket.on("hunt", (payload: unknown) => {
      const id = (payload as { playerId?: unknown } | null)?.playerId;
      if (typeof id === "string" && this.hidesRemotePresence(id)) return;
      if (typeof id === "string") this.notePeerActivity(id);
      this.receiveHuntCoop(payload);
    });
    socket.on("update", updateComing);
    socket.on("brawlState", (payload: unknown) => {
      this.parkView.receiveNetBrawl(payload ? parseBrawlSnapshot(payload) : null);
    });
    socket.on("cursor", (payload: unknown) => {
      const cursor = parseCursor(payload);
      if (!cursor || this.hidesRemotePresence(cursor.playerId, cursor.name)) return;
      this.notePeerActivity(cursor.playerId);
      this.remoteCursors.set(cursor.playerId, { name: cursor.name, x: cursor.x, z: cursor.z, at: performance.now() });
    });
    socket.on("wakeSeats", (seats: WakeSeats) => this.receiveWakeSeats(seats));
    socket.on("wakePose", (pose: WakePosePayload) => this.receiveWakePose(pose));
    socket.on("snowboard", (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const p = payload as SnowboardPosePayload;
      if (!p.playerId || this.hidesRemotePresence(p.playerId, p.name)) return;
      this.notePeerActivity(p.playerId);
      // Whoever is in the Meereswelt is not seen in the city
      if (p.active && p.trick === SEAWORLD_TAG) {
        if (this.view.peerFigures.has(p.playerId)) {
          this.view.peerFigures.remove(p.playerId);
          this.renderPlayers(this.peers);
        }
        if (this.seaworld?.active) this.seaworld.friend(p, this.lookOf(p.playerId));
        return;
      }
      if (p.active && typeof p.trick === "string" && p.trick.startsWith(HOME_TAG)) {
        if (this.view.peerFigures.has(p.playerId) && (isOpen(roomAt(p.x, p.z)) === false || this.homeView?.active && p.trick.split(/[:@]/)[1] === String(this.homeView.home.cell))) {
          this.view.peerFigures.remove(p.playerId);
          this.renderPlayers(this.peers);
        }
        // In the same house one sees each other
        this.seenHome.set(p.playerId, Number(p.trick.split(/[:@]/)[1]));
        if (this.homeView?.active && p.trick.split(/[:@]/)[1] === String(this.homeView.home.cell)) this.homeView.friend(p, this.lookOf(p.playerId));
        else {
          this.homeView?.friendGone(p.playerId);
          // Whoever is out in the garden can be seen from the town as well
          const out = this.inGarden(p);
          if (out) {
            this.view.gardens.away(p.playerId);
            this.view.setPeerFigure(out, this.lookOf(p.playerId));
          } else {
            const up = isUp(p.x);
            this.view.gardens.inside(p.playerId, Number(p.trick.split(/[:@]/)[1]), Math.max(0, Math.min(1, ((up ? p.x - UP : p.x) + 9) / 12)), up, this.lookOf(p.playerId) ?? defaultAvatarForSeed(p.name), performance.now());
          }
        }
        return;
      }
      this.homeView?.friendGone(p.playerId);
      this.view.gardens.away(p.playerId);
      this.seaworld?.friendGone(p.playerId);
      const fresh = !this.view.peerFigures.has(p.playerId);
      this.view.setPeerFigure(p, this.lookOf(p.playerId));
      // The figure takes the place of the pin on the map
      if (fresh) this.renderPlayers(this.peers);
    });
    socket.on("snowboardGone", (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const id = (payload as { playerId?: unknown }).playerId;
      if (typeof id === "string") {
        this.view.removePeerFigure(id);
        if (!this.hidesRemotePresence(id)) this.notePeerActivity(id);
      }
    });
    socket.on("cursorGone", (payload: unknown) => {
      const playerId = typeof (payload as { playerId?: unknown })?.playerId === "string"
        ? (payload as { playerId: string }).playerId
        : "";
      if (playerId) {
        this.remoteCursors.delete(playerId);
        // The server sends this only when that player's connection ended.
        if (this.peerPresence.get(playerId) && !this.isSelfPlayer(playerId)) {
          this.forgetPeerVisuals(playerId);
          this.peerPresence.remove(playerId);
          this.applyNetPlayers(this.peerPresence.snapshot);
        }
      }
    });
    socket.on("locks", (payload: LockSnapshot) => {
      const foreign = payload.locks.filter((lock) => lock.playerId !== this.playerId).map((lock) => lock.cell);
      this.foreignLocks = new Set(foreign);
      this.view.setLocks(this.city, foreign);
    });
    socket.on("lockResult", (payload: { denied: number[] }) => {
      this.denied.clear();
      for (const index of payload.denied) this.denied.add(index);
      if (this.stroke.length > 0) this.refreshPreview();
    });
    socket.on("commandResult", (result: CommandResult) => {
      if (this.stormFlight && result.id === this.stormFlight.id) this.stormFlight.acked = true;
      if (!result.ok) this.flash(REASONS[result.reason ?? "rejected"] ?? "Die Aktion wurde abgelehnt.");
      else if (result.reason) this.flash(REASONS[result.reason] ?? result.reason);
    });
  }

  private leave(): void {
    const wasMulti = this.mode === "multi";
    // The city keeps running locally; its autosave must never be posted over the coop room.
    if (wasMulti && this.activeCityId) this.serverSyncBlocked.add(this.activeCityId);
    // The room never delivered its city: what is in memory is not this city, so stop saving it.
    if (wasMulti && (!this.cityReady || this.guest)) this.activeCityId = null;
    this.guest = false;
    this.homePort = null;
    showGuestBar("");
    this.joinIntent = null;
    this.joinRetries = 0;
    this.leaveSocket();
    this.mode = "single";
    this.playerId = "";
    this.room = "";
    this.view.setLocks(this.city, []);
    this.hud.setJoined(false);
    this.hud.setMode("Singleplayer");
    this.hud.setPlayers("");
    this.wakeWatch.stop(false);
    this.wakeSeats = emptyWakeSeats();
    this.wakeBoat = null;
    if (this.wakeboardRide.active) this.wakeboardRide.setCrew({ role: this.wakeboardRide.state.role, driver: null, rider: null });
    this.clearRemotePresence();
    this.peers = [];
    this.netPeers = [];
    this.rosterSig = "";
    this.remoteCursors.clear();
    this.hud.setPeerCursors([]);
    this.hud.setPeerDoing([]);
    this.view.setPeers([]);
    this.parkView.setPeers([], { id: "", name: this.hud.playerName(), slot: 0 });
    this.parkView.receiveNetBrawl(null);
    this.lastRideId = -2;
    this.lastRideSeat = -2;
    this.parkView.setPeerActivity([]);
    if (this.demoBuddy.enabled) this.paintPresence(performance.now());
    else this.hud.setRoster([], "Du spielst allein.");
    this.resetChat();
    this.hud.setLobbyBackVisible(this.playing);
    if (wasMulti) {
      this.stormNetLoading = false;
      this.stormFlight = null;
      this.rememberWorker(true);
      this.flash("Getrennt. Diese Stadt läuft jetzt lokal weiter.");
    }
  }

  private leaveSocket(): void {
    this.lookedFrom = "";
    this.view.farIsles.clear();
    setNetLost(false);
    coopReset();
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.resetChat();
    if (gameSpeed() !== 1) {
      resetSpeed();
      this.worker.postMessage({ t: "speed", speed: 1 });
    }
  }

  private setDemoBuddy(on: boolean): void {
    saveDemoBuddyPref(on);
    this.demoBuddy.setEnabled(on, performance.now(), this.city);
    this.hud.setDemoBuddy(on);
    this.lastDemoPaint = 0;
    if (on) {
      this.paintPresence(performance.now());
      this.flash(`${DEMO_BUDDY_NAME} ist da (Test — schaut nur, baut nie).`);
    } else {
      this.remoteCursors.delete(DEMO_BUDDY_ID);
      if (this.mode === "multi") this.paintPresence(performance.now());
      else {
        this.peers = [];
        this.rosterSig = "";
        this.hud.setPeerDoing([]);
        this.hud.setPeerCursors([]);
        this.view.setPeers([]);
        this.parkView.setPeers([], { id: "", name: this.hud.playerName(), slot: 0 });
        this.parkView.setPeerActivity([]);
        this.hud.setPlayers("");
        this.hud.setRoster([], "Du spielst allein.");
      }
      this.flash("Test-Mitspieler aus.");
    }
  }

  private tickDemoBuddy(time: number): void {
    if (!this.demoBuddy.enabled) return;
    if (time - this.lastDemoPaint < 320) return;
    this.lastDemoPaint = time;
    this.paintPresence(time);
  }

  private localPresence(): { playerId: string; clientId: string; name: string } {
    const id = this.playerId || this.clientId;
    const self = this.peerPresence.get(id);
    return { playerId: id, clientId: this.clientId, name: self?.name ?? this.joinIntent?.name ?? this.hud.playerName() };
  }

  /** Another connection of the same player, for example one left behind by reopening the game. */
  private isDuplicatePresence(id: string, name?: string): boolean {
    if (id === DEMO_BUDDY_ID || id === GHOST_ID || id === REPLAY_ID) return false;
    if (id === this.playerId && this.playerId) return false;
    if (this.mode !== "multi" && !this.joinIntent) return false;
    return isOwnPresence({ id, name: name ?? this.peerPresence.get(id)?.name }, this.localPresence());
  }

  private hidesRemotePresence(id: string, name?: string): boolean {
    if (id === this.playerId && this.playerId) return true;
    if (this.isDuplicatePresence(id, name)) return true;
    return this.peerPresence.get(id) ? this.isDuplicatePresence(id) : false;
  }

  private forgetPeerVisuals(id: string): void {
    if (id === DEMO_BUDDY_ID || id === GHOST_ID || id === REPLAY_ID) return;
    this.view.removePeerFigure(id);
    this.view.gardens.away(id);
    this.remoteCursors.delete(id);
    this.homeView?.friendGone(id);
    this.seaworld?.friendGone(id);
    this.mineFriends.delete(id);
    this.mineScene?.removeFriend(id);
  }

  private clearRemotePresence(): void {
    const ids = new Set([
      ...this.peerPresence.snapshot.map((player) => player.id),
      ...this.netPeers.map((player) => player.id),
      ...this.peers.map((player) => player.id),
      ...this.remoteCursors.keys(),
      ...this.mineFriends.keys(),
    ]);
    for (const id of ids) if (id !== DEMO_BUDDY_ID) this.forgetPeerVisuals(id);
    this.view.peerFigures.keep(new Set(this.demoBuddy.enabled ? [DEMO_BUDDY_ID] : []));
    this.peerPresence.clear();
    this.netPeers = [];
    this.rosterSig = "";
    this.hud.setPeerCursors([]);
    this.view.setPeers([]);
    this.parkView.setPeers([], { id: this.playerId, name: this.hud.playerName(), slot: this.playerSlot });
    this.parkView.setPeerActivity([]);
    this.peers = [];
    this.hud.setPeerDoing([]);
    if (this.demoBuddy.enabled) this.paintPresence(performance.now());
  }

  private visibleNetPlayers(): PublicPlayer[] {
    return this.peerPresence.snapshot.filter((player) =>
      player.id === this.playerId || (!this.isDuplicatePresence(player.id, player.name) && !this.peerPresence.hidden(player.id)));
  }

  private notePeerActivity(id: string): void {
    if (this.peerPresence.touch(id, performance.now())) this.applyNetPlayers(this.peerPresence.snapshot);
  }

  private tickPeerPresence(): void {
    if (this.mode !== "multi" || !this.socket?.connected) return;
    const now = performance.now();
    const previous = this.presenceTickAt;
    if (now - previous < 1000) return;
    this.presenceTickAt = now;
    // Returning from a suspended tab: messages could not be processed meanwhile.
    if (previous > 0 && now - previous > 5000) this.peerPresence.resume(now);
    let changed = false;
    for (const id of this.peerPresence.expire(now)) {
      if (id === this.playerId) continue;
      this.forgetPeerVisuals(id);
      changed = true;
    }
    if (changed) this.applyNetPlayers(this.peerPresence.snapshot);
    if (now - this.presenceHeartbeatAt >= PEER_HEARTBEAT_MS) {
      this.presenceHeartbeatAt = now;
      const others = this.peerPresence.snapshot.some((player) => player.id !== this.playerId);
      // Active figures already tell the others that this connection lives. Otherwise the existing
      // "no figure" message is a harmless sign of life, also for players who only stand on the map.
      if (others && !this.snowboardRide.active && !this.skateRide.active && now - this.ownPoseSentAt > 6000) {
        this.socket.emit("snowboard", { active: false });
        this.figureOut = false;
      }
    }
  }

  private applyNetPlayers(players: PublicPlayer[]): void {
    this.peerPresence.update(players.filter((player) => player.id !== DEMO_BUDDY_ID), performance.now());
    for (const player of this.peerPresence.snapshot) {
      if (this.isDuplicatePresence(player.id, player.name)) this.forgetPeerVisuals(player.id);
    }
    const me = players.find((player) => player.id === this.playerId);
    if (me && this.mode === "multi") {
      const was = this.guest;
      this.guest = me.guest === true;
      if (was && !this.guest) {
        if (this.joinIntent) Object.assign(this.joinIntent, { guest: false, helper: true });
        noteVisit(this.profileId, this.room, "helper");
        this.flash("Du darfst hier jetzt mitbauen!");
        playSfx("goal");
      } else if (!was && this.guest && this.cityReady) {
        // Taken back: look around and ask again
        if (this.joinIntent) Object.assign(this.joinIntent, { guest: true, helper: false });
        noteVisit(this.profileId, this.room, "guest");
        this.asked = false;
        this.setTool("inspect");
        this.flash("Du bist hier wieder zu Gast und baust gerade nicht mit.");
      }
    }
    this.netPeers = this.visibleNetPlayers();
    this.paintGuestBar();
    // Left in the middle of building: what was not saved goes with them
    for (const [id, { cell, name }] of this.skateDrafts) if (!players.some((player) => player.id === id)) this.receiveSkateDraft(id, name, cell, null);
    if (this.mode === "multi") coopPresence(this.netPeers.filter((player) => !this.isSelfPlayer(player.id)));
    this.paintPresence(performance.now());
  }

  private isSelfPlayer(id: string): boolean {
    if (id === this.playerId && this.playerId) return true;
    return this.mode !== "multi" && id === LOCAL_SELF_ID;
  }

  private localSelfPlayer(): PublicPlayer {
    const activity = this.presenceActivity();
    const ride = this.parkView.isOpen ? this.parkView.ridePresence() : { rideId: -1, rideSeat: -1 };
    return {
      id: this.playerId || LOCAL_SELF_ID,
      name: this.hud.playerName() || "Du",
      slot: this.playerSlot,
      lookX: this.camera.target.x,
      lookZ: this.camera.target.z,
      doing: activity.doing,
      focus: activity.focus,
      rideId: ride.rideId,
      rideSeat: ride.rideSeat,
    };
  }

  /** Merge socket peers with optional local Testgast and refresh HUD / park marks. */
  private paintPresence(now: number): void {
    const demo = this.demoBuddy.sample(now, this.city);
    let list = this.netPeers.filter((player) => player.id !== DEMO_BUDDY_ID);
    if (demo) {
      const hasSelf = list.some((player) => this.isSelfPlayer(player.id) || (this.playerId !== "" && player.id === this.playerId));
      if (!hasSelf && this.mode !== "multi") list = [this.localSelfPlayer(), ...list];
      else if (!hasSelf && this.mode === "multi" && this.playerId) {
        // Room list sometimes arrives before self; keep demo visible anyway.
        list = [this.localSelfPlayer(), ...list];
      }
      list = [...list.filter((player) => player.id !== DEMO_BUDDY_ID), demo];
    }
    this.renderPlayers(list);
    if (demo) this.remoteCursors.set(DEMO_BUDDY_ID, { name: demo.name, x: demo.lookX, z: demo.lookZ });
    else this.remoteCursors.delete(DEMO_BUDDY_ID);
  }

  private renderPlayers(players: PublicPlayer[]): void {
    if (this.mode === "multi") {
      players = players.filter((player) => this.isSelfPlayer(player.id) || (!this.isDuplicatePresence(player.id, player.name) && !this.peerPresence.hidden(player.id)));
    }
    this.peers = players;
    const self = players.find((player) => this.isSelfPlayer(player.id));
    if (self && this.mode === "multi") this.playerSlot = self.slot;
    const living = new Set(players.map((player) => player.id));
    for (const id of [...this.remoteCursors.keys()]) {
      if (!living.has(id) && id !== DEMO_BUDDY_ID) this.remoteCursors.delete(id);
      else if (!living.has(id) && !this.demoBuddy.enabled) this.remoteCursors.delete(id);
    }
    this.view.peerFigures.keep(living);
    this.view.setPeers(
      players
        // Whoever is there as a figure (on foot, on a board, behind the boat) needs no pin on the map
        .filter((player) => !this.isSelfPlayer(player.id) && !this.view.peerFigures.has(player.id) && !(this.wakeWatch.active && wakeRoleOf(this.wakeSeats, player.id)))
        .map((player) => ({ x: player.lookX, z: player.lookZ, name: player.name, doing: player.doing ?? "", look: this.lookOf(player.id) ?? defaultAvatarForSeed(player.id) })),
    );
    const others = players.filter((player) => !this.isSelfPlayer(player.id));
    this.hud.setPeerDoing(
      others
        .filter((player) => player.doing)
        .map((player) => ({ name: player.name, doing: player.doing ?? "" })),
    );
    this.parkView.setPeerActivity(
      others.map((player) => ({
        id: player.id,
        name: player.name,
        doing: player.doing ?? "",
        focus: player.focus ?? "",
      })),
    );
    const selfId = self?.id || this.playerId || LOCAL_SELF_ID;
    this.parkView.setPeers(
      players
        .filter((player) => !this.isSelfPlayer(player.id))
        .map((player) => ({
          id: player.id,
          name: player.name,
          slot: player.slot,
          rideId: player.rideId ?? -1,
          rideSeat: player.rideSeat ?? -1,
        })),
      { id: selfId, name: this.hud.playerName(), slot: this.playerSlot },
    );
    const signature = players
      .map((player) => `${player.id}:${player.name}:${player.doing ?? ""}:${player.focus ?? ""}:${player.rideId ?? -1}:${player.rideSeat ?? -1}:${player.guest ? "g" : player.helper ? "h" : ""}${this.guest}`)
      .join("|");
    if (signature === this.rosterSig) return;
    this.rosterSig = signature;
    if (players.length === 0) {
      this.hud.setPlayers("");
      this.hud.setRoster([], this.mode === "multi" ? "Niemand ist verbunden." : "Du spielst allein.");
      this.hud.setPeerDoing([]);
      return;
    }
    const hasDemo = players.some((player) => player.id === DEMO_BUDDY_ID);
    const liveCount = players.filter((player) => player.id !== DEMO_BUDDY_ID).length;
    if (this.mode === "multi") {
      this.hud.setPlayers(liveCount > 1 ? `${liveCount}/${ROOM_MAX_PLAYERS} verbunden` : `${liveCount}/${ROOM_MAX_PLAYERS} wartet`);
    } else {
      this.hud.setPlayers(hasDemo ? "Testgast dabei" : "");
    }
    this.hud.setRoster(
      players.map((player) => ({
        id: player.id,
        name: player.id === DEMO_BUDDY_ID ? `${player.name} (Test)` : player.name,
        self: this.isSelfPlayer(player.id),
        present: true,
        doing: (player.rideId ?? -1) >= 0 ? "Mitfahren" : player.doing || undefined,
        following: this.followId === player.id,
        mayAllow: this.buildRight(player.id),
      })),
      hasDemo
        ? `${DEMO_BUDDY_NAME} ist lokal da — schaut Panels an und fährt mit, baut nie.`
        : liveCount > 1
          ? `Ihr seid ${liveCount} in diesem Raum (max. ${ROOM_MAX_PLAYERS}).`
          : this.mode === "multi"
            ? `Warte auf Mitspieler (bis zu ${ROOM_MAX_PLAYERS}).`
            : "Du spielst allein.",
    );
    if (this.mode === "multi") {
      this.hud.setChatEnabled(
        true,
        liveCount > 1 ? "Ihr schreibt in diesem Raum." : "Noch warte auf die zweite Person.",
      );
    }
  }

  private wavesAt = 0;

  // ---------------------------------------------------------------- friends: calling over and writing
  private online: FriendOnline[] = [];
  private friendsAt = 0;
  private readonly words = new Map<string, { mine: boolean; text: string }[]>();
  private friendCall: { from: AskFrom; at: number } | null = null;
  /** Said yes to somebody in another city: what to do once it is on screen. */
  private pendingMeet: AskFrom | null = null;
  private readonly friends = new FriendsList(document.querySelector<HTMLElement>("#roster-list")!, {
    rows: () => this.friendRows(),
    choices: () => this.meetChoices(),
    invite: (id, kind, label) => this.callFriend(id, kind, label),
    write: (id, text) => {
      if (!this.socket) return;
      this.socket.emit("ask", { to: id, kind: "msg", text, x: 0, z: 0, cell: -1 });
      this.keepWord(id, true, text);
    },
    words: (id) => this.words.get(id) ?? [],
    jump: (row) => {
      this.setRosterOpen(false);
      if (row.here) this.jumpToMate(row.id);
      else this.sailTo(row.code);
    },
    follow: (id) => this.toggleFollow(id),
    allow: (id, on) => this.letBuild(id, on),
  });

  private keepWord(id: string, mine: boolean, text: string): void {
    const list = this.words.get(id) ?? [];
    this.words.set(id, [...list, { mine, text }].slice(-30));
  }

  /** The server knows everybody in every city; who is in this one comes live. */
  private friendRows(): FriendRow[] {
    const here = this.peers.filter((peer) => !this.isSelfPlayer(peer.id)).map((peer): FriendRow => ({
      id: peer.id, name: peer.name, city: "", code: this.room, doing: peer.doing ?? "", players: this.peers.length, here: true,
      following: this.followId === peer.id, build: this.buildRight(peer.id),
    }));
    return [...here, ...this.online.filter((one) => !one.here && !here.some((row) => row.id === one.id))];
  }

  private stepFriends(time: number): void {
    if (!this.rosterOpen) return;
    if (this.mode === "multi" && this.socket && time - this.friendsAt > 3000) {
      this.friendsAt = time;
      this.socket.emit("friends");
    }
    this.friends.paint();
  }

  /** What I do right now comes first: the friend lands right in the middle of it. */
  private meetChoices(): { kind: AskKind; label: string }[] {
    const now = this.meetNow();
    const home = this.ownHomes.find((one) => homeStands(this.city, one));
    const list: { kind: AskKind; label: string }[] = [{ kind: now, label: now === "here" ? "Komm zu mir" : `Mitmachen: ${MEET_NAMES[now]}` }];
    if (now !== "here") list.push({ kind: "here", label: "Komm zu mir" });
    const more: AskKind[] = ["surf", "wake", "jetski", ...(this.city.services.includes(ServiceKind.SkiLift) ? ["snow" as const] : []), "skate", "pitbike", "bmx"];
    if (home) more.unshift("house", ...(home.pieces.some((piece) => piece.k === "billard") ? ["billard" as const] : []));
    return [...list, ...more.filter((kind) => kind !== now).map((kind) => ({ kind, label: MEET_NAMES[kind] }))];
  }

  private meetNow(): AskKind {
    if (this.homeView?.active) return this.homeView.playing === "billard" ? "billard" : "house";
    if (this.mineScene?.active) return "mine";
    if (this.seaworld?.active) return "seaworld";
    if (this.surfRide.active) return "surf";
    if (this.wakeboardRide.active) return "wake";
    if (this.waterRide.active) return "jetski";
    if (this.snowboardRide.active) return "snow";
    if (this.skateRide.active) return "skate";
    if (this.pitbikeRide.active) return "pitbike";
    if (this.landRide.active) return this.landRide.body.kind === "bmx" ? "bmx" : "here";
    return "here";
  }

  private callFriend(id: string, kind: AskKind, label: string): void {
    if (this.mode !== "multi" || !this.socket) return this.flash("Einladen geht, sobald du online bist.");
    const at = this.ridePose() ?? (this.walk.active ? this.walk : this.camera.target);
    const home = this.ownHomes.find((one) => homeStands(this.city, one));
    const cell = this.homeView?.active ? this.homeView.home.cell : kind === "mine" ? this.mineCell : home?.cell ?? -1;
    this.socket.emit("ask", { to: id, kind, text: "", x: at.x, z: at.z, cell });
    this.flash(`Einladung ist raus: ${label.replace("Mitmachen: ", "")}.`);
  }

  private gotAsk(raw: unknown): void {
    const ask = cleanAsk(raw);
    const { id, name, code, city, here } = (raw ?? {}) as Partial<AskFrom>;
    if (!ask || typeof id !== "string" || typeof name !== "string") return;
    const from: AskFrom = { ...ask, id, name: name.slice(0, 24), code: typeof code === "string" ? code : "", city: typeof city === "string" ? city.slice(0, 48) : "", here: here === true };
    if (from.kind === "msg") {
      this.keepWord(id, false, from.text);
      if (!this.rosterOpen) coopSays(from.name, from.text, () => {
        if (!this.cityHudShown()) return;
        this.setRosterOpen(true);
        this.friends.talk(id);
      });
      else playSfx("event");
    } else if (from.kind === "no") this.flash(`${from.name} kann gerade nicht.`);
    else if (from.kind === "yes") {
      this.flash(`${from.name} kommt!`);
      // Both start together, unless I am at it already
      const about = from.about ?? "here";
      if (about !== "here" && about !== this.meetNow()) this.meet({ ...from, kind: about });
    } else {
      this.friendCall = { from, at: performance.now() };
      playSfx("event");
      this.bell.add({ key: `ask-${id}-${Math.round(this.friendCall.at)}`, icon: "friend", title: `${from.name} lädt dich ein`, text: this.askText(from), open: () => this.sayYes(from) });
    }
  }
  private askText(from: AskFrom): string {
    return `${from.kind === "here" ? "Komm zu mir" : MEET_NAMES[from.kind]}${from.here ? "" : ` in ${from.city}`}`;
  }

  private sayYes(from: AskFrom): void {
    this.friendCall = null;
    showCoopInvite(null);
    this.socket?.emit("ask", { to: from.id, kind: "yes", about: from.kind, text: "", x: from.x, z: from.z, cell: from.cell });
    if (from.here) return this.meet(from);
    if (!from.code) return this.flash("Dorthin kann man gerade nicht.");
    this.exitSpecialModes({ closePark: true });
    this.sailTo(from.code);
    this.pendingMeet = this.pendingVoyageId === from.code || this.lobbyBusy ? from : null;
  }

  /** Right over to them, and into the same thing. */
  private meet({ kind, x, z, cell, id }: AskFrom): void {
    const beside = cityStreetStart(this.city, x, z, id ? 14 : 70);
    const at = { x: beside?.x ?? x, z: beside?.z ?? z, yaw: beside?.yaw ?? 0 };
    const house = this.homeAt(cell);
    if ((kind === "house" || kind === "billard") && house) {
      if (this.homeView?.active) return;
      this.exitSpecialModes({ closePark: true });
      this.enterHome(house, true);
    } else if (kind === "mine" && this.city.zones[cell] === Zone.Mine) this.enterMine(cell);
    else if (kind === "seaworld" && hasSeaworld(this.city)) this.enterSeaworld();
    else if (kind === "surf") this.startSurfing(-1, { x, z });
    else if (kind === "wake") this.startWakeboarding(-1, "rider", { x, z });
    else if (kind === "jetski") this.startWaterRide("jetski", { x, z });
    else if (kind === "snow") {
      const lift = this.city.services.indexOf(ServiceKind.SkiLift);
      if (snowUnder(this.city, x, z) > 0.1) this.startSnowboarding(-1, false, { x, z });
      else if (lift >= 0) this.startSnowboarding(lift);
      else this.flash("Hier liegt kein Schnee.");
    }
    else if (kind === "skate") this.startSkating(at.x, at.z, at.yaw);
    else if (kind === "pitbike") this.startCityPitbike(at);
    else if (kind === "bmx") this.startLandRide("bmx", at);
    else {
      this.exitSpecialModes({ closePark: true });
      if (beside) this.commitWalkStart(at.x, at.z, at.yaw);
      else if (!id) this.strollHere(x, z);
      else if (this.peers.some((peer) => peer.id === id)) this.jumpToMate(id);
      else this.camera.focusNear(x, z, 138);
    }
  }

  /** On foot on the nearest dry ground, where there are no streets. */
  private strollHere(x: number, z: number): void {
    let best = -1;
    let least = Infinity;
    for (let cell = 0; cell < this.city.terrain.length; cell += 1) {
      if (isWater(this.city, cell)) continue;
      const at = cellCoords(this.city, cell);
      const world = cellToWorld(this.city, at.x, at.y);
      const far = Math.hypot(world.x - x, world.z - z);
      if (far < least) [best, least] = [cell, far];
    }
    if (best < 0) return;
    const at = cellCoords(this.city, best);
    const world = cellToWorld(this.city, at.x, at.y);
    this.commitWalkStart(world.x, world.z, 0);
  }

  private liftInviteAt = 0;
  /** A friend celebrates at home. */
  private partyCall: { name: string; cell: number; at: number } | null = null;

  /** A friend rides up with a free place beside them, or is down in a mine: join with one tap, no matter how far they are. */
  private offerCompany(time: number): void {
    if (time - this.liftInviteAt < 400) return;
    this.liftInviteAt = time;
    const pair = this.mode === "multi" ? coupleOf(this.city.progress?.couples, this.profileId) : null;
    const dear = pair && partnerOf(pair, this.profileId!).name;
    wallet.pair = dear && this.netPeers.some((player) => player.name === dear && !this.isSelfPlayer(player.id)) ? PAIR_BONUS : 0;
    const friendly = this.friendCall;
    if (friendly && performance.now() - friendly.at > 45_000) this.friendCall = null;
    else if (friendly) {
      const { from } = friendly;
      showCoopInvite({ key: `ask:${Math.round(friendly.at)}`, text: `${from.name}: ${this.askText(from)}`, button: "Hin", stay: true, join: () => this.sayYes(from), away: () => {
        this.friendCall = null;
        this.socket?.emit("ask", { to: from.id, kind: "no", text: "", x: 0, z: 0, cell: -1 });
      } });
      return;
    }
    const race = this.raceCall;
    if (race && (performance.now() > race.until || this.races.riding)) this.raceCall = null;
    else if (race) {
      showCoopInvite({ key: `race:${Math.round(race.until)}`, text: race.text, button: "Mitfahren", stay: true, join: () => {
        this.raceCall = null;
        race.join();
      } });
      return;
    }
    const busy = this.mode !== "multi" || !this.playing || this.parkView.isOpen || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.wakeboardRide.active || this.pitbikeRide.active
      || this.skateRide.active || this.excavatorRide.active || this.plane.active || this.balloon.active || this.mineScene?.active || this.seaworld?.active || this.voyage?.active || this.homeView?.active || this.dive?.active || (this.snowboardRide.active && this.snowboardRide.state.ridingLift);
    const call = this.called;
    if (call && performance.now() - call.at > 14_000) this.called = null;
    else if (call && !busy && !this.walk.active && !this.snowboardRide.active) {
      showCoopInvite({ key: `call:${Math.round(call.at)}`, text: `${call.name} ruft dich`, button: "Hinfliegen", stay: true, join: () => {
        this.called = null;
        this.camera.focusNear(call.x, call.z);
      } });
      return;
    }
    if (this.wooCall && coupleOf(this.city.progress?.couples, this.profileId)) this.wooCall = null;
    const asked = this.wooCall;
    if (asked && performance.now() - asked.at > 60_000) this.wooCall = null;
    else if (asked) {
      showCoopInvite({ key: `woo:${Math.round(asked.at)}`, text: `${asked.name} fragt: Willst du mich heiraten?`, button: "Ja!", stay: true, join: () => {
        this.wooCall = null;
        this.woo("yes", asked.id);
        this.flash(`Ihr habt Ja gesagt! ${asked.name} sucht jetzt den Ort aus.`);
      } });
      return;
    }
    const feast = busy ? null : this.wedding.invite();
    if (feast) {
      showCoopInvite({ key: `wed:${feast.id}`, text: feast.text, button: "Zuschauen", stay: true, join: () => this.wedding.watch(feast.id) });
      return;
    }
    const party = this.partyCall;
    if (party && performance.now() - party.at > 25_000) this.partyCall = null;
    else if (party && !busy) {
      showCoopInvite({ key: `party:${Math.round(party.at)}`, text: `${party.name} feiert eine Party`, button: "Mitfeiern", stay: true, join: () => {
        this.partyCall = null;
        this.enterHome(this.homeAt(party.cell), true);
      } });
      return;
    }
    const seats = busy ? [] : this.view.peerFigures.liftSeats();
    const friend = seats.find((seat) => {
      const lift = this.view.skiResort.liftAt(seat.cell);
      return lift && liftChairToJoin(lift.model.id, lift.line.length, seat.cell, seats) !== null;
    });
    if (friend) {
      showCoopInvite({ key: `lift:${friend.id}`, text: `${friend.name} sitzt im Lift`, button: "Dazusetzen", join: () => this.startSnowboarding(friend.cell, true) });
      return;
    }
    const lift = busy || this.snowboardRide.active ? null : this.view.peerFigures.lift();
    if (lift) {
      showCoopInvite({ key: `land:${lift.id}`, text: lift.kind === "car" ? `${lift.name} fährt Auto` : `${lift.name} fährt Schneemobil`, button: lift.kind === "car" ? "Einsteigen" : "Dranhängen", join: () => this.rideAlong(lift.id, lift.name) });
      return;
    }
    const now = performance.now();
    const miner = busy ? undefined : [...this.mineFriends].find(([, at]) => now - at.at < 4000 && this.city.zones[at.cell] === Zone.Mine);
    showCoopInvite(miner ? { key: `mine:${miner[0]}`, text: `${miner[1].name} ist in der Mine`, button: "Dazukommen", join: () => this.enterMine(miner[1].cell) } : this.diverToJoin(busy) ?? this.visitorToJoin(busy));
  }

  private diverToJoin(busy: boolean): Parameters<typeof showCoopInvite>[0] {
    if (busy) return null;
    const boat = this.city.progress?.sea?.boats.find((b) => b.divers.length > 0 && !b.divers.includes(this.myName()));
    return boat ? { key: `dive:${boat.divers[0]}`, text: `${boat.divers[0]} taucht`, button: "Mittauchen", join: () => this.startDive(boat.id) } : null;
  }

  private streetsAt = 0;
  private streetsSent = "";
  /** When a player before us last said who parks where. */
  private streetsLed = -Infinity;

  /** One player says who parks where and where it crashed, otherwise everybody sees other numbers. */
  private emitStreets(time: number): void {
    if (this.mode !== "multi" || !this.socket?.connected || this.peers.length < 2 || time - this.streetsAt < 1500) return;
    this.streetsAt = time;
    if (time - this.streetsLed < 9000 || this.zooView.open) return;
    const news = this.view.streetNews();
    if (news.lots.length > 60) news.lots.length = 60;
    const text = JSON.stringify(news);
    if (text === this.streetsSent && Math.floor(time / 4500) === Math.floor((time - 1500) / 4500)) return;
    this.streetsSent = text;
    this.socket.emit("peer", { k: "p", ...news });
  }

  /** The first player in the room says how the waves run where somebody surfs. */
  private emitWaves(time: number): void {
    if (this.mode !== "multi" || !this.socket?.connected || this.peers.length < 2 || time - this.wavesAt < 1600) return;
    if (this.peers.some((player) => !this.isSelfPlayer(player.id) && player.slot < this.playerSlot)) return;
    const places: { x: number; z: number }[] = this.peers.flatMap((player) => (player.doing === "Surft" ? this.view.peerFigures.place(player.id) ?? [] : []));
    if (this.surfRide.active) places.unshift(this.surfRide.state);
    if (this.waterRide.active) places.unshift(this.waterRide.body);
    // Someone on the wakeboard near a break needs the same waves too
    const boat = this.wakeboardRide.active ? { x: this.wakeboardRide.state.boatX, z: this.wakeboardRide.state.boatZ } : this.wakeWatch.active ? this.wakeBoat : null;
    if (boat && this.view.surfWaves.sims.some((sim) => !sim.calm && Math.hypot(sim.spot.originX - boat.x, sim.spot.originZ - boat.z) < 160)) places.push(boat);
    if (places.length === 0) return;
    // Two breaks in use: in turns
    const place = places[Math.floor(time / 1600) % places.length]!;
    const sim = this.view.surfWaves.nearest(place.x, place.z);
    if (!sim) return;
    this.wavesAt = time;
    this.socket.emit("peer", { k: "w", id: this.view.surfWaves.sims.indexOf(sim), waves: sim.snapshot() });
  }

  private lookOf(id: string): AvatarConfig | null {
    const look = this.peers.find((player) => player.id === id)?.avatar;
    if (!look) return null;
    const second = (this.stickers.get(id) ?? 0) > performance.now();
    return { ...sanitizeAvatarConfig(look, id), ...(second ? { sticker: true } : {}) };
  }

  /** Who wears the "2nd" sticker, and until when. */
  private readonly stickers = new Map<string, number>();

  private ownAvatar(): AvatarConfig | undefined {
    const look = listProfiles(localStorage).find((p) => p.id === this.profileId)?.avatar;
    myArt.board = look?.artBoard ?? "";
    return look && (this.stickers.get("me") ?? 0) > performance.now() ? { ...look, sticker: true } : look;
  }

  private figureAt = 0;
  private visitorToJoin(busy: boolean): Parameters<typeof showCoopInvite>[0] {
    for (const player of busy ? [] : this.netPeers) {
      if (this.isSelfPlayer(player.id)) continue;
      const host = player.doing === "Zuhause" ? player.name : /^Bei (.+) zuhause$/.exec(player.doing ?? "")?.[1];
      const cell = this.seenHome.get(player.id);
      const home = host && this.city.progress?.homes?.find((entry) => entry.name === host && (cell === undefined || entry.cell === cell) && homeStands(this.city, entry));
      if (!home) continue;
      const mine = home.owner === this.profileId;
      return { key: `home:${player.id}`, text: mine ? `${player.name} besucht dich zuhause` : player.doing === "Zuhause" ? `${player.name} ist zuhause` : `${player.name} ist bei ${host}`, button: mine ? "Nach Hause" : this.hostIn(home) ? "Klingeln" : "Besuchen", join: () => this.enterHome(home) };
    }
    const guest = busy ? undefined : this.netPeers.find((player) => !this.isSelfPlayer(player.id) && player.doing === "In der Meereswelt");
    return guest && hasSeaworld(this.city) ? { key: `sea:${guest.id}`, text: `${guest.name} ist in der Meereswelt`, button: "Dazukommen", join: () => this.enterSeaworld() } : null;
  }

  private figureKey = "";
  private figureOut = false;

  /** The free view over the map, not in a vehicle, on foot, under water or underground. */
  private get looksFromAbove(): boolean {
    return this.playing && !this.camera.walking && !this.balloon.active && !this.plane.active && !this.wakeboardRide.active && !this.snowboardRide.active && !this.trainRide.active
      && !this.skateRide.active && !this.excavatorRide.active && !this.dive?.active && !this.mineScene?.active && !this.seaworld?.active && !this.voyage?.active && !this.homeView?.active;
  }

  /** Between the camera and what it looks at, a little to the side: whoever shares the view still sees the middle. */
  private angelPlace(): { x: number; y: number; z: number; yaw: number } {
    const { target, camera } = this.camera;
    const bx = camera.position.x - target.x;
    const by = camera.position.y - target.y;
    const bz = camera.position.z - target.z;
    const flat = Math.hypot(bx, bz) || 1;
    const far = Math.hypot(flat, by);
    const aside = Math.min(70, far * 0.2);
    const x = target.x + bx * 0.22 + (bz / flat) * aside;
    const z = target.z + bz * 0.22 - (bx / flat) * aside;
    const round = (v: number) => Math.round(v * 5) / 5;
    return { x: round(x), y: round(cityGroundY(this.city, x, z) + Math.min(60, Math.max(11, by * 0.3))), z: round(z), yaw: Math.atan2(-bx, -bz) };
  }

  /** On foot, surfing or on the pitbike: the others see the own figure move (board riders on snow and concrete send theirs themselves). */
  private emitFigure(time: number): void {
    if (this.mode !== "multi" || !this.socket?.connected || time - this.figureAt < 75) return;
    let pose: Omit<SnowboardPosePayload, "playerId" | "name" | "active"> | null = null;
    const flat = { pitch: 0, roll: 0, speed: 0, trick: "", grinding: false, airborne: false, lookSeed: 1 };
    if (this.peers.length > 1 && !this.parkView.isOpen) {
      const air = this.plane.figure ?? this.balloon.figure;
      const hall = this.seaworld?.active ? this.seaworld.figure : null;
      if (hall) pose = { ...flat, ...hall, gear: "walk", trick: SEAWORLD_TAG };
      else if (this.seaworld?.active || this.voyage?.active) pose = null;
      else if (this.homeView?.active) pose = this.homeView.figure ? { ...flat, gear: "walk", ...this.homeView.figure } : null;
      else if (this.dive?.active) pose = { ...flat, x: this.diveWalk.x, y: this.diveWalk.y, z: this.diveWalk.z, yaw: this.diveWalk.yaw + Math.PI, gear: "dive" };
      else if (this.boatVisit.figure) pose = { ...flat, ...this.boatVisit.figure, gear: "walk", airborne: true };
      else if (air) pose = { ...flat, ...air, gear: "air", airborne: true };
      else if (this.surfRide.active) pose = this.surfRide.pose;
      else if (this.wakeboardRide.active && this.wakeboardRide.onCable) pose = this.wakeboardRide.cablePose;
      else if (this.waterRide.active) pose = this.waterRide.pose;
      else if (this.pitbikeRide.active) pose = this.pitbikeRide.pose;
      else if (this.landRide.active) pose = this.landRide.pose;
      else if (this.landGuest.active) {
        const { at, yaw, host } = this.landGuest;
        pose = { ...flat, x: at.x, y: at.y, z: at.z, yaw, gear: "guest", host };
      } else if (this.walk.active) pose = { ...flat, x: this.walk.x, y: this.walk.y - WALK_EYE, z: this.walk.z, ...this.walk.move, gear: "walk" };
      else if (this.fishingMode.active) pose = { ...flat, ...this.fishingMode.stand!, gear: "walk", trick: ANGLER_TAG };
      else if (this.looksFromAbove) pose = { ...flat, ...this.angelPlace(), gear: "angel" };
    }
    if (!pose) {
      // The board rides say goodbye on their own
      if (this.figureOut && !this.snowboardRide.active && !this.skateRide.active) this.socket.emit("snowboard", { active: false });
      this.figureOut = false;
      return;
    }
    const key = `${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.z.toFixed(2)},${pose.yaw.toFixed(2)},${pose.pitch.toFixed(2)},${pose.roll.toFixed(2)},${pose.trick},${sportGoals.worn}`;
    if (this.figureOut && key === this.figureKey && time - this.figureAt < 1500) return;
    this.figureKey = key;
    this.figureAt = time;
    this.figureOut = true;
    this.ownPoseSentAt = performance.now();
    this.socket.emit("snowboard", { ...pose, ...(pose.gear === "surf" || pose.gear === "pitbike" || this.waterRide.active || this.landRide.active ? { board: sportGoals.worn } : {}), active: true });
  }

  /** What this client is doing right now (for coop partners). */
  private presenceActivity(): { doing: string; focus: string } {
    const park = this.parkView.activity();
    if (park.doing) return park;
    if (this.dive?.active) return { doing: "Taucht im Meer", focus: "city" };
    if (this.mineScene?.active) return { doing: "In der Untergrund-Mine", focus: "city" };
    if (this.seaworld?.active) return { doing: "In der Meereswelt", focus: "city" };
    if (this.voyage?.active) return { doing: "Auf großer Fahrt", focus: "city" };
    if (this.homeView?.active) return { doing: this.homeView.mine ? "Zuhause" : `Bei ${this.homeView.home.name} zuhause`, focus: "city" };
    if (this.balloon.active) return { doing: this.balloon.phase === "parachute" ? "Am Fallschirm" : "Im Heißluftballon", focus: "city" };
    if (this.surfRide.active) return { doing: "Surft", focus: "city" };
    if (this.trainRide.active) return { doing: this.trainRide.driving ? "Fährt die Einschienenbahn" : "Sitzt in der Einschienenbahn", focus: "city" };
    if (this.waterRide.active) return { doing: { jetski: "Auf dem Jetski", dolphin: "Reitet auf einem Delfin", kite: "Beim Kitesurfen", sail: "Im Segelboot", boat: "Im Forschungsboot" }[this.waterRide.body.kind], focus: "city" };
    if (this.wakeboardRide.active) return { doing: this.wakeboardRide.state.role === "driver" ? "Fährt das Wakeboard-Boot" : "Wakeboardet", focus: "city" };
    if (this.snowboardRide.active) return { doing: this.snowboardRide.state.ridingLift ? "Im Sessellift" : "Auf dem Snowboard", focus: "city" };
    if (this.skateRide.active) return { doing: "Auf dem Skateboard", focus: "city" };
    if (this.pitbikeRide.active) return { doing: "Auf dem Pitbike", focus: "city" };
    if (this.landRide.active) return { doing: { car: "Fährt Auto", bmx: "Auf dem BMX", sled: "Auf dem Schneemobil" }[this.landRide.body.kind], focus: "city" };
    if (this.landGuest.active) return { doing: "Fährt mit", focus: "city" };
    if (this.excavatorRide.active) return { doing: "Im Bagger", focus: "city" };
    if (this.plane.active) return { doing: "Im Flugzeug", focus: "city" };
    if (this.mateCam.active) return { doing: "Schaut zu", focus: "city" };
    if (this.fishingMode.active) return { doing: "Angelt", focus: "city" };
    if (this.walk.active) return { doing: "Zu Fuß in der Stadt", focus: "city" };
    if (this.tool !== "inspect") return { doing: `Baut ${this.toolLabel()}`, focus: "city" };
    return { doing: "Schaut sich um", focus: "city" };
  }

  private emitPresence(time: number, inPark: boolean): void {
    if (this.mode !== "multi" || !this.socket) return;
    const { doing, focus } = this.presenceActivity();
    const changed = doing !== this.lastDoing || focus !== this.lastFocus;
    if (!changed && time - this.lastLook < 280) return;
    this.lastLook = time;
    this.lastDoing = doing;
    this.lastFocus = focus;
    let x = this.dive?.active ? this.diveWalk.x : this.camera.target.x;
    let z = this.dive?.active ? this.diveWalk.z : this.camera.target.z;
    if (inPark) {
      const gate = this.city.progress?.zoo?.gate ?? -1;
      if (gate >= 0) {
        const cell = cellCoords(this.city, gate);
        const world = cellToWorld(this.city, cell.x, cell.y);
        x = world.x;
        z = world.z;
      }
    }
    this.socket.emit("look", { x, z, doing, focus });
  }

  /** Broadcast camera look + Mitfahren seat so partners see nametags in the train. */
  private emitRidePresence(time: number, inPark: boolean): void {
    if (this.mode !== "multi" || !this.socket) return;
    const ride = inPark ? this.parkView.ridePresence() : { rideId: -1, rideSeat: -1 };
    const rideChanged = ride.rideId !== this.lastRideId || ride.rideSeat !== this.lastRideSeat;
    if (!rideChanged && time - this.lastLook < 280) return;
    this.lastLook = time;
    this.lastRideId = ride.rideId;
    this.lastRideSeat = ride.rideSeat;
    let x = this.dive?.active ? this.diveWalk.x : this.camera.target.x;
    let z = this.dive?.active ? this.diveWalk.z : this.camera.target.z;
    if (inPark) {
      const gate = this.city.progress?.zoo?.gate ?? -1;
      if (gate >= 0) {
        const cell = cellCoords(this.city, gate);
        const world = cellToWorld(this.city, cell.x, cell.y);
        x = world.x;
        z = world.z;
      }
    }
    this.socket.emit("look", { x, z, rideId: ride.rideId, rideSeat: ride.rideSeat });
  }

  private onTick(message: TickMessage): void {
    if (message.t !== "tick" || this.mode !== "single" || message.generation !== this.generation) return;
    const cells = asUint8Array(message.cells);
    if (!cells) return;
    writeCity(this.city, cells, message.meta);
    storeStormDamage(this.city, this.stormDamage);
    if (this.stormRepairPending.length > 0) {
      const ack = message.stormRepairAck ?? 0;
      this.stormRepairPending = this.stormRepairPending.filter((p) => p.seq > ack);
      for (const p of this.stormRepairPending) this.city.funds -= p.cost;
    }
    this.publish(message.meta);
    if (this.stroke.length > 0) this.refreshPreview();
  }

  private rememberWorker(running: boolean, meta?: SimMeta): void {
    this.generation += 1;
    if (!this.stormNetLoading && (this.stormDamage.count() > 0 || this.city.progress?.stormDamage)) {
      storeStormDamage(this.city, this.stormDamage);
      if (meta) {
        if (this.city.progress) meta = { ...meta, progress: { ...(meta.progress ?? this.city.progress) } };
        if (meta.progress) {
          if (this.city.progress?.stormDamage) meta.progress.stormDamage = this.stormDamage.serialize();
          else delete meta.progress.stormDamage;
        }
      }
    }
    if (this.stormRepairPending.length > 0) {
      // The current city already contains these payments; old ticks are discarded by the new generation.
      if (meta) meta = { ...meta, funds: this.city.funds };
      this.stormRepairPending = [];
    }
    meta ??= buildMeta(this.city);
    this.worker.postMessage({
      t: "reset",
      generation: this.generation,
      running,
      cells: packCells(this.city),
      meta,
    });
  }

  /** Map of the server after this message; null when a piece is missing. */
  private receiveCells(payload: StatePayload): Uint8Array | null {
    const whole = asUint8Array(payload.cells);
    if (whole) {
      this.serverCells = whole.slice();
      this.serverSeq = payload.seq ?? -1;
      return this.serverCells;
    }
    const bytes = asUint8Array(payload.patch?.bytes);
    if (!payload.patch || !bytes || !this.serverCells || payload.patch.base !== this.serverSeq || !applyCellDiff(this.serverCells, bytes)) {
      this.serverCells = null;
      return null;
    }
    this.serverSeq = payload.patch.seq;
    return this.serverCells;
  }

  private harvestTick = -1;

  /** Every few seconds: wood lies ready at the lumber camps, so a sign pops up there. */
  private showHarvest(): void {
    const round = Math.floor(this.city.tick / 16);
    if (round === this.harvestTick) return;
    const first = this.harvestTick < 0 || round !== this.harvestTick + 1;
    this.harvestTick = round;
    if (first || (this.city.wood ?? 0) >= WOOD_STOCK_MAX) return;
    const camps = cellsWith(this.city.zones, Zone.Lumber);
    if (camps.length === 0) return;
    const staff = staffCounts(this.city);
    // The stock is credited every fourth tick
    for (const cell of camps) if (this.city.levels[cell]! > 0) this.view.goodsReady(cell, 4 * lumberWoodYield(this.city, cell, staff[cell]!));
  }

  private publish(meta: SimMeta = buildMeta(this.city)): void {
    if (this.lookCard.open) this.lookCard.sync();
    this.roadCard.refresh();
    this.lastPublish = { meta, city: this.city, tick: this.city.tick, revision: this.city.revision };
    this.noticeArrivals();
    this.showHarvest();
    const live = this.liveOverlays();
    this.view.surfForecast.wanted = live.surf;
    document.body.dataset.powerNet = live.power ? "on" : "off";
    document.body.dataset.waterNet = live.water ? "on" : "off";
    this.hud.setOverlays(live);
    this.tellSeason();
    this.hud.setStats(meta, (bit) => goalProgress(this.city, bit), (bit) => (this.briefOpen ? goalStep(this.city, bit) : null));
    this.coachNow();
    this.hud.setBuildUnlock(Math.max(meta.progress?.rank ?? 0, rankFor(meta.stats.population)), this.playKind === "level");
    this.lastStats = meta.stats;
    this.watchPower();
    this.watchCalls();
    this.stepGreeting(meta);
    this.stepPass();
    this.syncWildlifeUi();
    this.life.update(this.city, meta);
    this.paintHave();
    this.cityFb.update(this.city, this.view.policeStatus());
    this.familyDir.update(this.city);
    this.orders.update(this.city);
    this.zooView.update(this.city);
    this.parkView.update(this.city);
    const syncStart = performance.now();
    const arriving = this.waveNext && (this.mode !== "multi" || this.cityReady) && !voyageHolding();
    if (arriving) {
      this.waveNext = false;
      if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) this.view.introWave(this.city);
    }
    this.view.sync(this.city, live);
    if (arriving) {
      showArrival(this.arrivalName(this.activeCityId || this.room || "Stadt"), 3);
      endArrival(350);
      this.frameTown();
      this.startCamIntro();
    }
    this.view.lastSyncMs = performance.now() - syncStart;
    if (this.playKind === "level") this.syncLevel();
    else this.maybeAutoSave();
    // Only refresh an open building or truck panel; never auto-switch to a car (B1).
    if (this.focus === "cell" && this.selected >= 0) this.showCell(cellCoords(this.city, this.selected));
    else if (this.focus === "truck" && this.selectedTruckId !== null) this.showTruckById(this.selectedTruckId, true);
  }

  /** Opens the view on the liveliest quarter instead of the middle of the map. An empty island keeps the overview. */
  private frameTown(): void {
    const { width, height, levels, services } = this.city;
    const block = 8;
    const wide = Math.ceil(width / block);
    const share = new Float32Array(wide * Math.ceil(height / block));
    for (let i = 0; i < levels.length; i += 1) {
      const worth = levels[i]! > 0 ? 1 + levels[i]! * 0.4 : services[i] ? 0.6 : 0;
      if (worth) share[Math.floor(Math.floor(i / width) / block) * wide + Math.floor((i % width) / block)]! += worth;
    }
    let best = -1;
    for (let i = 0; i < share.length; i += 1) if (share[i]! > (best < 0 ? 2.5 : share[best]!)) best = i;
    if (best < 0) return;
    // Middle of what stands in this block and the ones around it
    const bx = best % wide;
    const by = Math.floor(best / wide);
    let sum = 0;
    let sx = 0;
    let sy = 0;
    for (let y = Math.max(0, (by - 1) * block); y < Math.min(height, (by + 2) * block); y += 1) {
      for (let x = Math.max(0, (bx - 1) * block); x < Math.min(width, (bx + 2) * block); x += 1) {
        const i = y * width + x;
        const worth = levels[i]! > 0 ? 1 + levels[i]! * 0.4 : services[i] ? 0.6 : 0;
        sum += worth;
        sx += x * worth;
        sy += y * worth;
      }
    }
    const world = cellToWorld(this.city, sx / sum, sy / sum);
    this.camera.lookAt(world.x, world.z);
    this.camera.distance = Math.min(230, 120 + Math.sqrt(sum) * 6);
  }

  private frameOpening(): void {
    this.camera.resetOverview();
    const ocean = oceanMask(this.city);
    for (let y = this.city.height - 8; y >= 8; y -= 1) {
      for (let x = 10; x < this.city.width - 10; x += 1) {
        const index = cellIndex(this.city, x, y);
        if (!isBeach(this.city, index) && !adjacentToOcean(this.city, index, ocean)) continue;
        if (this.city.terrain[index] === 1) continue;
        const world = cellToWorld(this.city, x, y);
        this.camera.lookAt(world.x, world.z - 18);
        this.camera.distance = 252;
        this.camera.polar = 0.94;
        this.camera.lookLift = 10;
        this.camera.azimuth = 0.58;
        return;
      }
    }
  }

  private noticeArrivals(): void {
    const now = this.city.shipments ?? [];
    if (this.lastShipments.length > 0) {
      for (const prev of this.lastShipments) {
        const still = now.some((entry) => entry.cell === prev.cell && entry.due === prev.due && entry.money === prev.money && entry.food === prev.food);
        if (still) continue;
        const service = this.city.services[prev.cell];
        playSfx(service === ServiceKind.Airport ? "plane" : service === ServiceKind.Harbor ? "horn" : "cash");
        if (prev.money > 0) {
          this.flash(`Lieferung angekommen: +${prev.money.toLocaleString("de-DE")} €`);
          window.setTimeout(() => playSfx("cash"), 900);
        } else if (prev.food > 0) this.flash(`Fracht angekommen: +${prev.food} Nahrung`);
      }
    }
    this.lastShipments = now.map((entry) => ({ cell: entry.cell, due: entry.due, money: entry.money, food: entry.food }));
  }

  /** 0.138.1: city state is here → sign at step 2; the next publish draws it with the build-up wave. */
  private startArrival(name: string): void {
    if (this.activeCityId === "look" || new URLSearchParams(location.search).has("look")) return;
    this.waveNext = true;
    showArrival(this.arrivalName(name), 2);
  }

  private arrivalName(key: string): string {
    const ready = readyTown(key);
    if (ready) return ready.name;
    const isle = parseIsle(key);
    if (isle) return isleName(isle);
    const slot = this.currentProfileCities().find((entry) => entry.id === key);
    const raw = slot?.name || key.replace(/^level-/, "Level ");
    return raw.length > 28 ? raw.slice(0, 27) + "…" : raw;
  }

  /** 0.138.1: from a high top-down view into the normal camera (skipped on tap / reduced motion). */
  private startCamIntro(): void {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    // Targets are read on the first frame, after any camera reset of the same load.
    this.camIntro = { t0: performance.now(), fromD: NaN, toD: NaN, fromP: 0.42, toP: NaN };
    const skip = (): void => {
      if (this.camIntro && !Number.isNaN(this.camIntro.toD)) {
        this.camera.distance = this.camIntro.toD;
        this.camera.polar = this.camIntro.toP;
      }
      this.camIntro = null;
      endArrival();
    };
    window.addEventListener("pointerdown", skip, { once: true, capture: true });
    window.addEventListener("wheel", skip, { once: true, capture: true, passive: true });
  }

  private stepCamIntro(): void {
    const intro = this.camIntro;
    if (!intro) return;
    if (Number.isNaN(intro.toD)) {
      if (this.camera.easing) {
        this.camIntro = null;
        return;
      }
      intro.toD = this.camera.distance;
      intro.toP = this.camera.polar;
      intro.fromD = Math.min(intro.toD * 1.9, 520);
      intro.t0 = performance.now();
    }
    const k = Math.min(1, (performance.now() - intro.t0) / 1300);
    const e = 1 - (1 - k) ** 3;
    this.camera.distance = intro.fromD + (intro.toD - intro.fromD) * e;
    this.camera.polar = intro.fromP + (intro.toP - intro.fromP) * e;
    if (k >= 1) this.camIntro = null;
  }

  private wildlifeFlashAt = -Infinity;

  private syncWildlifeUi(): void {
    if (!this.wildlifeCard) return;
    const suppressPill = !this.playing || this.parkView.isOpen || this.walk.active || this.balloon.active;
    this.wildlifeCard.sync(this.city, suppressPill);
    const alert = activeWildlife(this.city)?.lastAlert;
    if (!alert) return;
    if (this.lastWildlifeAlertTick < 0) {
      this.lastWildlifeAlertTick = alert.tick;
      return;
    }
    if (alert.tick > this.lastWildlifeAlertTick) {
      this.lastWildlifeAlertTick = alert.tick;
      const spName = speciesInfo(alert.species)?.name ?? alert.species;
      if (alert.kind === "attack") {
        // The animal pill stays up anyway; the message only comes once in a while.
        const now = performance.now();
        if (now - this.wildlifeFlashAt > 240_000) {
          this.wildlifeFlashAt = now;
          this.flash("Wildes Tier in der Nähe der Häuser! (" + spName + ")");
        }
      } else if (alert.kind === "captured") {
        const who = alert.animalName ? alert.animalName + " (" + spName + ")" : spName;
        const where = alert.habitatName ? " im " + alert.habitatName : " im Zoo";
        this.flash("Eingefangen: " + who + " lebt jetzt" + where + "!");
      } else {
        this.flash(spName + " wurde vom Zoo-Ranger sicher in die Wildnis verjagt.");
      }
    }
  }

  /** 0.187: Guarantee clean mutual exclusion across all special 3D modes (balloon, plane, dive, mine, walk, park). */
  private exitSpecialModes(opts: { clearDitching?: boolean; closePark?: boolean } = {}): void {
    if (this.tour.active) this.endTour();
    if (this.pierWheel?.active) this.pierWheel.stop(false);
    if (this.fishingMode.active) this.exitFishing();
    if (this.balloon?.active) this.balloon.exit("orbit");
    if (this.plane?.active) {
      const wasPark = this.plane.currentRealm === "park";
      this.plane.exit("orbit");
      if (wasPark) {
        this.plane.group.parent?.remove(this.plane.group);
        this.view.attach(this.plane.group);
      }
    }
    if (opts.clearDitching) this.plane?.clearDitching();
    if (this.dive?.active) this.endDive();
    else if (this.diveWalk?.active) this.diveWalk.exit();
    if (this.mineScene?.active) this.exitMine();
    window.clearTimeout(this.moveIn);
    this.seaworld?.exit();
    this.voyage?.exit();
    this.homeView?.exit();
    if (this.wakeboardRide?.active) this.wakeboardRide.stop(false);
    if (this.surfRide?.active) this.surfRide.stop(false);
    this.boatVisit?.stopHop();
    if (this.waterRide?.active) this.waterRide.stop(false);
    if (this.landRide?.active) {
      this.landRide.stop(false);
      this.duty.stop();
      this.view.setWalking(false);
    }
    if (this.landGuest?.active) {
      this.landGuest.stop();
      this.view.peerFigures.rideWith(null, defaultAvatarForSeed(""));
      this.view.setWalking(false);
    }
    if (this.trainRide?.active) this.trainRide.end(true);
    if (this.snowboardRide?.active) this.snowboardRide.stop(false);
    if (this.skateRide?.active) this.skateRide.stop(false);
    this.skateBuilder?.close(false, false);
    this.reefCard?.hide();
    this.runBuilder?.close(false);
    this.raceBuilder?.close(false);
    this.trainBuilder?.close(false);
    this.wakeBuilder?.close(false);
    this.customRailBuilder?.close(false);
    this.routeCard?.close();
    this.trainCard?.close();
    this.photo?.close();
    this.album?.close();
    this.placesCard?.close();
    this.festCard?.close();
    if (this.pitbikeRide?.active) {
      this.pitbikeRide.stop(true);
      this.view.setWalking(false);
    }
    if (this.excavatorRide?.active) this.excavatorRide.stop();
    if (this.walk?.active) this.walk.exit();
    if (this.walkStart?.open) this.cancelWalkStart();
    this.wheel?.hide();
    this.searchBox?.hide();
    this.signals?.clear();
    this.called = null;
    this.cancelPendingAutoDive();
    this.radar?.stop();
    delete document.body.dataset.sonar;
    this.closeAllPanels();
    this.seaPanel?.hide();
    this.wildlifeCard?.hide();
    // Whoever starts something has answered the invitation
    showCoopInvite(null);
    if (opts.closePark && this.parkView?.isOpen) this.parkView.close();
    setAudioMode("normal");
  }

  private resetUiForCityChange(): void {
    this.exitSpecialModes({ clearDitching: true, closePark: true });
    if (!isPlainTune(devTune())) this.useTune(plainTune());
    this.focus = null;
    this.selected = -1;
      this.view.setSnowCannonRadius(null, null);
    this.lastShipments = [];
    this.life.reset();
    this.orders.reset();
    this.zooView.closeShop();
    this.zooView.hide();
    this.parkView.close();
    this.parkView.hideGate();
    this.statusUntil = 0;
    this.hud.hideInspect();
    this.hud.hideLevelEnd();
    this.hud.clearToast();
    this.hud.setStatus("Bereit zum Bauen.");
  }

  private maybeAutoSave(): void {
    if (!this.playing || this.playKind === "level") return;
    if (!this.activeCityId) return;
    if (performance.now() - this.lastSave < AUTO_SAVE_MS) return;
    this.lastSave = performance.now();
    if (this.persistActiveCity(undefined, true)) this.hud.showSaveToast("Stadt gespeichert");
  }

  private describe(cell: { x: number; y: number } | null): void {
    if (performance.now() < this.statusUntil) return;
    if (this.tool.startsWith("fence_")) return this.hud.setStatus(this.fenceHint());
    if (!cell) {
      this.hud.setStatus(this.mode === "multi" ? `Koopraum ${this.room}` : "Bereit zum Bauen.");
      return;
    }
    const index = cellIndex(this.city, cell.x, cell.y);
    if ((this.building || this.tool === "line" || this.tool === "pipe") && (this.tool === "line" || this.tool === "pipe" || this.erasing)) {
      this.hud.setStatus(this.cursorHint());
      return;
    }
    if (this.tool !== "inspect" && !this.panMode && !this.orbitMode) {
      const kind = SERVICES[this.tool];
      const building = BUILDINGS[this.tool as keyof typeof BUILDINGS];
      const reason = kind
        ? placeBlockReason(this.city, index, "service", { kind })
        : building
          ? placeBlockReason(this.city, index, "build")
          : this.tool === "road" || this.tool === "dirt" || this.tool === "avenue" || this.tool === "fill" || this.tool === "bulldoze"
            ? placeBlockReason(this.city, index, this.tool)
            : this.tool === "flatten"
              ? placeBlockReason(this.city, index, "sculpt", { mode: "flat" })
              : this.tool === "raise"
                ? placeBlockReason(this.city, index, "sculpt", { mode: "raise" })
                : null;
      if (reason) {
        this.hud.setStatus(reason);
        return;
      }
      if (this.roadTool) {
        if (this.building || this.stroke.length > 0) {
          this.hud.setStatus(this.cursorHint());
          return;
        }
        const bridge = isWater(this.city, index);
        const cost = this.cellCost(index);
        this.hud.setStatus(`${bridge ? "Brücke" : this.toolLabel()} · ${cost.toLocaleString("de-DE")} €`);
        return;
      }
      if (building) {
        const miss = supplyMissingHint(this.city, index, building.zone);
        if (miss) {
          this.hud.setStatus(miss);
          return;
        }
        this.hud.setStatus(`${this.cost().toLocaleString("de-DE")} € · versorgt`);
        return;
      }
    }
    const parts = [`Feld ${cell.x}, ${cell.y}`];
    if (isRoad(this.city, index)) parts.push("Straße");
    if (isRail(this.city, index)) parts.push("Haltestelle der Einschienenbahn");
    if (isLine(this.city, index) || isPipe(this.city, index)) {
      const power = (this.city.utility[index] & POWER_BIT) !== 0;
      const water = (this.city.utility[index] & WATER_BIT) !== 0;
      parts.push(power || water ? "Leitung aktiv" : "Leitung ohne Versorgung");
    }
    const service = serviceInfo(this.city.services[index]);
    if (service) parts.push(service.name);
    if (this.city.zones[index] === Zone.Residential) parts.push(`Wohnen Stufe ${this.city.levels[index]}`);
    if (this.city.zones[index] === Zone.Commercial) parts.push(`Gewerbe Stufe ${this.city.levels[index]}`);
    if (this.city.zones[index] === Zone.Industrial) parts.push(`Industrie Stufe ${this.city.levels[index]}`);
    if (this.city.zones[index] === Zone.Farm) parts.push("Bauernhof");
    if (!isDeco(this.city.services[index])) {
      parts.push((this.city.utility[index] & POWER_BIT) !== 0 ? "Strom" : "kein Strom");
      parts.push((this.city.utility[index] & WATER_BIT) !== 0 ? "Wasser" : "kein Wasser");
    }
    this.hud.setStatus(parts.join(" · "));
  }

  /** Rough top of whatever stands under a world point (terrain + building), so the close-up camera never clips in. */
  private cameraFloor(x: number, z: number): number {
    const cell = worldToCell(this.city, x, z);
    if (!cell || !inBounds(this.city, cell.x, cell.y)) return 0;
    const index = cellIndex(this.city, cell.x, cell.y);
    const ground = cellHeight(this.city, cell.x, cell.y);
    const service = this.city.services[index];
    if (service === ServiceKind.Skatepark || service === ServiceKind.SkateparkPart || service === ServiceKind.Park) return ground + 3;
    if (service) return ground + 12;
    const level = this.city.levels[index];
    if (level <= 0) return ground;
    const zone = this.city.zones[index];
    if (zone === Zone.Farm) return ground + 5;
    if (zone === Zone.Industrial) return ground + 12;
    const tall = zone === Zone.Commercial ? [0, 9, 16, 34] : [0, 8, 14, 30];
    return ground + (tall[Math.min(level, 3)] ?? 30);
  }

  // ------------------------------------------------------------ 0.137 Dev-Menü hooks

  private devStats(): Record<string, string | number> {
    const park = this.parkView.isOpen ? this.parkView.devStats() : null;
    const life = this.view.lifeStats();
    return park
      ? { Ansicht: "Erlebnispark", ...park, Grafik: this.view.gfxLevel().level, Verbindung: this.devNet() }
      : {
          Ansicht: "Stadt",
          "Draw Calls": this.view.drawCalls,
          Dreiecke: this.view.triangles,
          Autos: life.cars,
          Bewohner: life.pedestrians + life.residents,
          Tiere: this.city.progress?.zoo?.animals.length ?? 0,
          Grafik: this.view.gfxLevel().level,
          Verbindung: this.devNet(),
        };
  }

  private devNet(): string {
    if (this.mode !== "multi") return "Solo";
    return this.socket?.connected ? `Koop · ${this.room}` : "getrennt";
  }

  private devMoney(): string {
    if (this.mode === "multi") {
      if (!this.socket?.connected) return "Gerade keine Verbindung.";
      if (this.city.funds >= 50_000_000) return "Die Stadtkasse ist schon voll.";
      this.socket.emit("peer", { k: "d", tune: devTune(), money: true });
      return "+50.000 € für eure Stadt.";
    }
    this.city.funds = Math.min(50_000_000, this.city.funds + 50_000);
    this.rememberWorker(true);
    this.publish();
    return "+50.000 € gutgeschrieben.";
  }

  /** Break the player rides on, else the one the camera looks at. */
  private waveInView(): SurfWaveSim | null {
    if (!this.playing) return null;
    const wake = this.wakeboardRide.state;
    const at = this.surfRide.active ? this.surfRide.state : this.waterRide.active ? this.waterRide.body : this.wakeboardRide.active ? { x: wake.boatX, z: wake.boatZ } : this.camera.target;
    return this.view.surfWaves.nearest(at.x, at.z);
  }

  /** Settings of the dev menu, own or from a friend. */
  private useTune(next: DevTune): void {
    const waves = JSON.stringify(next.wave) !== JSON.stringify(devTune().wave);
    setDevTune(next);
    if (waves) this.view.surfWaves.setTune(next.wave);
    paintDevMenu();
  }

  private tuneAt = 0;
  private tuneTold = -1e9;
  private tuneTimer = 0;
  /** Everybody in the room gets it; a slider under the finger sends at most ten times a second. */
  private shareTune(next: DevTune): void {
    this.useTune(cleanDevTune(next));
    if (this.mode !== "multi" || this.tuneTimer) return;
    this.tuneTimer = window.setTimeout(() => {
      this.tuneTimer = 0;
      this.tuneAt = performance.now();
      this.socket?.emit("peer", { k: "d", tune: devTune() });
    }, Math.max(0, this.tuneAt + 110 - performance.now()));
  }

  private sendWave(): string {
    const { surfWaves } = this.view;
    if (surfWaves.sims.every((sim) => sim.calm)) return "Vor dieser Insel bricht keine Welle.";
    const sim = this.waveInView();
    if (!sim?.sendWave()) return "Die nächste ist schon da.";
    // The first player in the room leads the waves: ask for the same one there
    if (this.mode === "multi") this.socket?.emit("peer", { k: "d", tune: devTune(), go: surfWaves.sims.indexOf(sim) });
    return "Welle kommt.";
  }

  private devCameraInfo(): string {
    if (this.parkView.isOpen) return this.parkView.devCamera();
    const c = this.camera;
    return `x ${c.target.x.toFixed(1)} · z ${c.target.z.toFixed(1)} · Abstand ${c.distance.toFixed(0)} · Winkel ${((c.azimuth * 180) / Math.PI).toFixed(0)}° · Neigung ${((c.polar * 180) / Math.PI).toFixed(0)}°`;
  }

  private devResetCamera(): void {
    if (this.parkView.isOpen) {
      this.parkView.devResetCamera();
      return;
    }
    this.camera.resetOverview();
  }

  private flash(text: string): void {
    this.statusUntil = performance.now() + 2600;
    this.hud.flashStatus(text);
    this.parkView?.notice(text);
  }

  private emitCursor(event: PointerEvent): void {
    if (this.mode !== "multi" || !this.socket) return;
    const now = performance.now();
    if (now - this.lastCursor < 50) return;
    this.lastCursor = now;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera.camera);
    const point = this.raycaster.ray.intersectPlane(this.ground, this.hit);
    if (!point) return;
    this.socket.emit("cursor", { x: point.x, z: point.z });
  }

  private paintPeerCursors(): void {
    if (this.remoteCursors.size === 0) {
      if (this.peerCursorsPainted) {
        this.hud.setPeerCursors([]);
        this.peerCursorsPainted = false;
      }
      return;
    }
    if (this.mode !== "multi" && !this.demoBuddy.enabled) {
      if (this.peerCursorsPainted) {
        this.hud.setPeerCursors([]);
        this.peerCursorsPainted = false;
      }
      return;
    }
    this.peerCursorsPainted = true;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    const marks: { id: string; name: string; doing?: string; x: number; y: number }[] = [];
    const now = performance.now();
    for (const [id, cursor] of this.remoteCursors) {
      // Whoever stands in the world as a figure carries their name there already
      if (this.view.peerFigures.has(id)) continue;
      // Where somebody pointed a while ago tells nothing, their figure already carries the name
      if (cursor.at !== undefined && now - cursor.at > 5000) continue;
      this.cursorNdc.set(cursor.x, 6, cursor.z).project(this.camera.camera);
      if (this.cursorNdc.z < -1 || this.cursorNdc.z > 1) continue;
      const peer = this.peers.find((entry) => entry.id === id);
      marks.push({
        id,
        name: cursor.name,
        doing: peer?.doing || undefined,
        x: (this.cursorNdc.x * 0.5 + 0.5) * width,
        y: (-this.cursorNdc.y * 0.5 + 0.5) * height,
      });
    }
    this.hud.setPeerCursors(marks);
  }

  private pick(event: { clientX: number; clientY: number }, modeOverride?: "inspect" | "ground"): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera.camera);
    const mode = modeOverride ?? (this.tool === "inspect" ? "inspect" : "ground");
    const hit = pickCityRay(this.city, this.raycaster.ray.origin, this.raycaster.ray.direction, mode);
    if (mode === "inspect") this.lastPickHit = hit;
    if (!hit) {
      const point = this.raycaster.ray.intersectPlane(this.ground, this.hit);
      if (!point) return null;
      if (this.tool === "fill") return this.fillTarget(point.x, point.z);
      return worldToCell(this.city, point.x, point.z);
    }
    if (this.tool === "fill") return this.fillTarget(hit.point.x, hit.point.z);
    if (this.tool === "harbor") {
      const snapped = resolveHarborCell(this.city, hit.index);
      return cellCoords(this.city, snapped);
    }
    return hit.cell;
  }

  private rectStroke(ax: number, ay: number, bx: number, by: number, maxSpan = 11): number[] {
    // Without a wish up to 12×12 = 144 cells per drag
    const cx = bx > ax ? Math.min(bx, ax + maxSpan) : Math.max(bx, ax - maxSpan);
    const cy = by > ay ? Math.min(by, ay + maxSpan) : Math.max(by, ay - maxSpan);
    const x0 = Math.max(0, Math.min(ax, cx));
    const x1 = Math.min(this.city.width - 1, Math.max(ax, cx));
    const y0 = Math.max(0, Math.min(ay, cy));
    const y1 = Math.min(this.city.height - 1, Math.max(ay, cy));
    const out: number[] = [];
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        out.push(cellIndex(this.city, x, y));
      }
    }
    return out;
  }

  private fillTarget(worldX: number, worldZ: number): { x: number; y: number } | null {
    const direct = worldToCell(this.city, worldX, worldZ);
    if (this.anchor && direct) return direct;
    if (direct && canPlace(this.city, cellIndex(this.city, direct.x, direct.y), "fill")) return direct;
    const cx = worldX / CELL_SIZE + this.city.width / 2;
    const cy = worldZ / CELL_SIZE + this.city.height / 2;
    let best: { x: number; y: number } | null = null;
    let bestDistance = 1.4;
    for (let y = Math.floor(cy) - 1; y <= Math.ceil(cy) + 1; y += 1) {
      for (let x = Math.floor(cx) - 1; x <= Math.ceil(cx) + 1; x += 1) {
        if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
        if (x < 0 || y < 0 || x >= this.city.width || y >= this.city.height) continue;
        if (!canPlace(this.city, cellIndex(this.city, x, y), "fill")) continue;
        const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (distance < bestDistance) {
          best = { x, y };
          bestDistance = distance;
        }
      }
    }
    return best ?? direct;
  }

  /** If the saved city looks wiped but a backup holds a real one, put the backup back. */
  private healSlot(id: string): void {
    const best = this.profileId ? listCitySlots(localStorage, this.profileId).find((slot) => slot.id === id)?.backup : undefined;
    if (!best) return;
    if (restoreCityBackup(id, localStorage, this.profileId ?? undefined)) {
      this.flash("Die Stadt war leer. Das Backup wurde wiederhergestellt.");
    }
  }

  private restoreBackupCard(code: string): void {
    if (!restoreCityBackup(code, localStorage, this.profileId ?? undefined)) {
      this.hud.setSaveNote("Das Backup ließ sich nicht wiederherstellen.");
      return;
    }
    if (this.activeCityId === code) this.activeCityId = null;
    this.hud.setSaveNote(`„${code}“ wurde aus dem Backup wiederhergestellt.`);
    void this.refreshLobby();
  }

  /** Hand this room the local save if the server's city is empty (restart, new room, lost file). */
  private seedRoomFromLocal(payload: WelcomePayload): void {
    const local = loadCitySlot(payload.room, localStorage);
    if (!local) return;
    const mine = saveSubstance(local);
    if (mine < EMPTY_SUBSTANCE) return;
    if (payload.seedable) {
      const { thumb: _thumb, ...rest } = local;
      this.socket?.emit("seed", { save: rest });
      this.flash("Dein gespeicherter Stand wird an den Server übergeben.");
      return;
    }
    if ((payload.substance ?? 0) * 4 < mine) {
      this.flash("Auf dem Server ist diese Stadt viel kleiner als dein lokaler Stand. Lokal bleibt alles gesichert.");
    }
  }

  private loadLocalCity(id: string): void {
    this.healSlot(id);
    const save = loadCitySlot(id, localStorage);
    const loaded = save ? saveToCity(save) : null;
    if (!loaded) {
      this.flash("Diese Stadt ließ sich nicht laden.");
      return;
    }
    this.joinIntent = null;
    this.leaveSocket();
    this.clearLevel();
    this.mode = "single";
    this.playing = true;
    this.activeCityId = id;
    this.cityReady = true;
    this.resetUiForCityChange();
    this.hud.setRoomName(id);
    this.startArrival(id);
    saveLastRoomName(id);
    this.hud.setJoined(false);
    this.hud.setMode("Singleplayer");
    this.hud.setPlayers("");
    this.hud.setLobby(false);
    this.hud.setLobbyBackVisible(true);
    this.beginSession(false);
    this.adoptCity(packCells(loaded), buildMeta(loaded));
    this.city.gen = loaded.gen ? { ...loaded.gen } : undefined;
    refreshUtilities(this.city);
    this.rememberWorker(true);
    this.setTool("inspect");
    this.camera.resetOverview();
    this.lastSave = performance.now();
    this.publish();
  }

  private async openCoopCity(code: string): Promise<void> {
    if (!this.beginLobbyLoad(code)) return;
    this.healSlot(code);
    const live = this.lastRooms.find((entry) => entry.code === code && entry.players > 0);
    if (live) {
      this.join(code, this.hud.playerName());
      return;
    }
    const save = loadCitySlot(code, localStorage);
    const onServer = this.lastRoomCodes.includes(code);
    // Upload only to create a city the server does not have yet, or as its owner. The server
    // additionally rejects stale revisions, so an older local save never replaces the room.
    const upload = save && !this.serverSyncBlocked.has(code) && (!onServer || loadCityAuth(code, localStorage) !== null);
    if (upload) {
      const pushed = await this.pushCityToServer(save);
      if (!pushed.code && !pushed.reason) {
        this.endLobbyLoad(isDevServer
          ? "Koop-Server nicht erreichbar (Port 8787). Die Stadt ist lokal offen; Beitreten geht, sobald der Server läuft."
          : "Koop-Server nicht erreichbar. Die Stadt ist lokal offen; Beitreten geht, sobald der Server läuft.");
        if (save) this.loadLocalCity(code);
        return;
      }
    }
    this.join(code, this.hud.playerName());
  }

  private async startNewCoop(): Promise<void> {
    const typed = this.hud.roomName().trim();
    const id = allocateCityCode(typed, this.knownCodes());
    if (!id) {
      this.flash("Der Name braucht mindestens zwei Buchstaben oder Ziffern.");
      return;
    }
    if (!this.beginLobbyLoad("new")) return;
    const fresh = createCity(undefined, undefined, this.hud.mapGenOptions());
    if (this.hud.relaxedMode()) fresh.relaxed = true;
    ensureProgress(fresh).season = this.hud.startSeason();
    await this.launchCity(fresh, typed || id, id, "Neue Insel");
  }

  private async launchCity(fresh: CityState, name: string, id: string, fact: string): Promise<void> {
    this.adoptCity(packCells(fresh), buildMeta(fresh));
    // 0.141.1: a new city exists locally right away — draw its island now, not after the server join.
    {
      const { width, height } = this.city;
      setVoyageIsland((x, y) => !isWater(this.city, y * width + x), width, height);
      this.cacheIslandOutline(id);
      setVoyageFacts([{ label: "", value: fact }]);
    }
    this.city.gen = fresh.gen ? { ...fresh.gen } : undefined;
    if (fresh.gen && hasRelief(fresh.gen)) {
      const spot = townSpot(fresh.gen, fresh.width, fresh.height);
      const world = cellToWorld(fresh, spot.x, spot.y);
      this.camera.resetOverview();
      this.camera.target.set(world.x, 0, world.z);
    }
    this.activeCityId = id;
    this.cityReady = true;
    this.hud.setRoomName(id);
    saveLastRoomName(id);
    const ready = readyTown(id) !== null;
    // The server keeps every city: a full storage on this device must not keep anybody out
    const kept = !ready && this.persistActiveCity(name);
    const pushed = await this.pushCityToServer((kept ? loadCitySlot(id, localStorage) : null) ?? cityToSave(this.city, name, id));
    // Refused means somebody else was quicker: their town is just as good
    const code = pushed.code ?? (ready && pushed.reason ? id : null);
    if (!code) {
      this.endLobbyLoad(isDevServer
        ? "Koop-Server nicht erreichbar (Port 8787). Die Stadt ist lokal offen; Beitreten geht, sobald der Server läuft."
        : "Koop-Server nicht erreichbar. Die Stadt ist lokal offen; Beitreten geht, sobald der Server läuft.");
      this.enterLocalPlay(id);
      return;
    }
    this.join(id, this.hud.playerName());
  }

  private knownCodes(): string[] {
    const profileIds = listProfiles(localStorage).map((profile) => profile.id);
    return [...new Set([...SHOW_TOWNS.map(showTownCode), ...listAllCityIds(localStorage, profileIds), ...this.lastRoomCodes])];
  }

  private currentProfileCities() {
    if (!this.profileId) return [];
    ensureMoneytownSlot(localStorage, this.profileId);
    return listCitySlots(localStorage, this.profileId);
  }

  private persistActiveCity(displayName?: string, auto = false): boolean {
    // The island of somebody else is not for this device to keep
    if (this.playKind === "level" || !this.activeCityId || this.guest) return false;
    // Joined a room whose city has not arrived yet: memory holds some other city.
    if (!this.cityReady) return false;
    if (!this.stormNetLoading) storeStormDamage(this.city, this.stormDamage);
    const id = this.activeCityId;
    // Shared and kept on the server: no copy that fills up this device (over half a megabyte each)
    if (this.mode === "multi" && readyTown(id)) {
      this.publishRoomThumb(auto);
      return true;
    }
    const existing = loadCitySlot(id, localStorage);
    const name = (displayName && displayName.trim()) || existing?.name || id;
    const shot = this.thumb?.url;
    const thumb = this.captureCityThumb(auto) ?? existing?.thumb;
    const save = cityToSave(this.city, name, id, thumb);
    let written = writeCitySlotResult(id, save, localStorage, this.profileId ?? undefined);
    if (written === "quota" && this.clearServerCopies(id)) written = writeCitySlotResult(id, save, localStorage, this.profileId ?? undefined);
    if (written === "quota") {
      // Shared: the server keeps the city anyway. Alone: send it there, and only speak up about what happened.
      if (this.mode === "multi") return true;
      if (this.mayAutoPush(id)) {
        void this.pushCityToServer(save).then((sent) => this.warnSaveRefused("quota", sent.code !== null));
        return false;
      }
    }
    if (written === "ok") this.stormSaveDirty = this.stormDamage.count() > 0;
    if (written !== "ok") {
      this.warnSaveRefused(written);
      return false;
    }
    this.hud.setContinueVisible(true);
    try {
      localStorage.setItem("cityline.facts." + id, JSON.stringify(this.cityFacts(this.city)));
    } catch {
      /* storage full or blocked */
    }
    if (this.mode === "multi" && thumb !== shot) this.publishRoomThumb();
    if (this.mode === "single" && this.mayAutoPush(id)) void this.pushCityToServer(save);
    if (this.profileId) this.cloud.citySaved(this.profileId, id);
    return true;
  }

  private saveStormDamageOnExit(): void {
    if (!this.playing || !this.activeCityId || !this.cityReady || this.playKind === "level") return;
    if (this.mode === "multi") this.sendStormDamage(true);
    if (!this.stormSaveDirty || this.stormNetLoading) return;
    this.persistActiveCity(undefined, true);
  }

  /** Full device: drop what can be drawn again and copies of friends' cities, which live on the server and are never uploaded from here. */
  private clearServerCopies(keep: string): boolean {
    let freed = false;
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("cityline.coast.") && !key.startsWith("cityline.facts.")) continue;
      localStorage.removeItem(key);
      freed = true;
    }
    for (const room of this.lastRooms) {
      if (room.code === keep || !room.population || !loadCitySlot(room.code, localStorage)) continue;
      if (!wasCoopJoined(room.code, localStorage) || loadCityAuth(room.code, localStorage) !== null) continue;
      deleteCitySlot(room.code, localStorage, this.profileId ?? undefined);
      freed = true;
    }
    return freed;
  }

  private warnSaveRefused(result: WriteResult, onServer = false): void {
    const now = performance.now();
    if (now - this.lastGuardWarn < 60_000) return;
    this.lastGuardWarn = now;
    if (result === "shrink" || result === "older") {
      this.flash("Sicherung: Diese Stadt ist viel leerer oder älter als der gespeicherte Stand und wurde nicht überschrieben. Im Menü gibt es das Backup.");
    } else if (result === "quota") {
      this.flash(onServer
        ? "Auf diesem Gerät ist kein Platz mehr. Der neueste Stand liegt sicher auf dem Server."
        : "Auf diesem Gerät ist kein Platz mehr, und der Server ist nicht erreichbar. Die Stadt ist gerade nicht gesichert.");
    }
  }

  /** Background sync only for cities this device owns, or never played in coop here. */
  private mayAutoPush(id: string): boolean {
    if (this.serverSyncBlocked.has(id)) return false;
    return loadCityAuth(id, localStorage) !== null || !wasCoopJoined(id, localStorage);
  }

  /** `code` on success; `reason` when the server refused; neither when it was unreachable. */
  private pushCityToServer(save: CitySave, shared = false): Promise<{ code: string | null; reason?: string }> {
    const run = this.pushQueue.then(() => this.sendCityToServer(save, shared));
    this.pushQueue = run.catch(() => undefined);
    return run;
  }

  private async sendCityToServer(save: CitySave, shared: boolean): Promise<{ code: string | null; reason?: string }> {
    const id = save.id ?? "";
    const auth = id ? loadCityAuth(id, localStorage) : null;
    try {
      const response = await fetch(apiUrl("/api/cities"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(shared ? { ...this.cityPushBody(save, auth), shared } : this.cityPushBody(save, auth)),
      });
      const body = (await response.json()) as CityPushReply;
      if (!response.ok || !body.ok || !body.code) {
        const reason = body.reason ?? "rejected";
        // The server has a newer or foreign city under this code: stop syncing over it.
        if (id && reason !== "bad_city") this.serverSyncBlocked.add(id);
        return { code: null, reason };
      }
      rememberCityPush(body.code, body, localStorage);
      return { code: body.code };
    } catch {
      return { code: null };
    }
  }

  private startLevel(id: number, coop: boolean): void {
    const level = levelById(id);
    if (!level) return;
    if (!isLevelOpen(id, loadUnlockedLevel(this.profileId))) {
      this.flash("Dieses Level ist noch gesperrt.");
      return;
    }
    if (coop) {
      const tag = this.hud.roomName();
      const code = levelRoomCode(id, tag);
      if (!code) {
        this.flash("Für Koop braucht der Stadtname mindestens zwei Buchstaben oder Ziffern.");
        return;
      }
      this.pendingVoyageId = code;
      if (!this.beginLobbyLoad(`level-${id}`)) return;
      this.join(tag, this.hud.playerName(), id);
      return;
    }
    this.leaveSocket();
    this.mode = "single";
    this.playing = true;
    this.resetUiForCityChange();
    this.startArrival(`Level ${id}`);
    const fresh = createLevelCity(level);
    this.adoptCity(packCells(fresh), buildMeta(fresh));
    refreshUtilities(this.city);
    this.enterLevel(id, `Level ${id} · ${level.title}`);
    this.rememberWorker(true);
    this.setTool("inspect");
    this.camera.resetOverview();
    this.publish();
    this.flash(`Aufgabe: ${level.blurb}`);
  }

  private enterLevel(id: number, mode: string): void {
    this.playKind = "level";
    this.activeCityId = null;
    this.levelId = id;
    this.levelSettled = false;
    this.levelStartedTick = this.city.tick;
    this.hud.hideLevelEnd();
    this.hud.setPlayKind("level");
    this.hud.setMode(mode);
    this.hud.setLobby(false);
    this.hud.setLobbyBackVisible(true);
    this.hud.setLevelUnlock(loadUnlockedLevel(this.profileId), id);
    this.beginSession(true);
  }

  private applyLevelSync(sync: LevelSync): void {
    this.playKind = "level";
    this.levelId = sync.id;
    this.levelStartedTick = sync.startedTick;
    this.hud.setPlayKind("level");
    if (sync.outcome === "won" && !this.levelSettled) this.finishLevel(true);
    else if (sync.outcome === "lost" && !this.levelSettled) this.finishLevel(false);
    else if (sync.outcome === "playing" && this.levelSettled) {
      this.levelSettled = false;
      this.hud.hideLevelEnd();
    }
  }

  private retryLevel(): void {
    if (this.levelId <= 0) return;
    if (this.mode === "multi") {
      this.socket?.emit("levelReset");
      this.levelSettled = false;
      this.hud.hideLevelEnd();
      return;
    }
    this.startLevel(this.levelId, false);
  }

  private nextLevel(): void {
    if (this.levelId <= 0 || this.levelId >= LEVEL_COUNT) return;
    const next = this.levelId + 1;
    if (this.mode === "multi") {
      const parsed = parseLevelRoom(this.room);
      const tag = parsed?.tag ?? this.hud.roomName();
      this.join(tag, this.hud.playerName(), next);
      return;
    }
    this.startLevel(next, false);
  }

  private syncLevel(): void {
    const level = levelById(this.levelId);
    if (!level) return;
    const status = evaluateLevel(level, this.city, this.levelStartedTick);
    this.hud.setLevelBrief(status);
    if (this.mode === "multi") return;
    if (this.levelSettled) return;
    if (status.won) this.finishLevel(true);
    else if (status.failed) this.finishLevel(false);
  }

  private finishLevel(won: boolean): void {
    this.levelSettled = true;
    if (this.mode === "single") this.rememberWorker(false);
    const level = levelById(this.levelId);
    if (!level) return;
    this.setBriefOpen(true);
    if (won) {
      const unlocked = unlockAfterWin(level.id, this.profileId);
      if (this.profileId) void this.cloud.sync(this.profileId);
      this.hud.setLevelUnlock(unlocked, level.id);
      this.hud.showLevelEnd({
        won: true,
        title: "Level geschafft",
        text: level.id >= LEVEL_COUNT
          ? "Alle zehn Level sind geschafft. Du kannst sie jederzeit nochmal spielen."
          : `${level.title} ist geschafft. Das nächste Level ist frei.`,
        next: level.id < LEVEL_COUNT,
      });
      playSfx("win");
      this.hud.pulseFunds("good");
      this.camera.resetOverview();
      this.flash("Level geschafft.");
      return;
    }
    this.hud.showLevelEnd({
      won: false,
      title: "Zeit abgelaufen",
      text: "Die Aufgabe ist in der Zeit nicht fertig geworden. Nochmal versuchen oder zurück zur Levelwahl.",
      next: false,
    });
    playSfx("lose");
    this.flash("Zeit abgelaufen.");
  }

  private clearLevel(): void {
    this.playKind = "free";
    this.levelId = 0;
    this.levelStartedTick = 0;
    this.levelSettled = false;
    this.hud.setPlayKind("free");
    this.hud.hideLevelEnd();
  }

  private beginSession(level: boolean): void {
    this.hud.resetQuests();
    this.miniMap.reset();
    this.bell.reset();
    this.callsSeen.clear();
    this.callEnd = this.city.progress?.calls?.last?.id ?? 0;
    this.duty.stop();
    leaveJail();
    this.greetAt = level ? 0 : performance.now() + 3500;
    this.leftAt = 0;
    this.setBriefOpen(level && !isCompactHud());
  }

  private goalStep(step: GoalStep): void {
    this.setBriefOpen(false);
    playSfx("click");
    if (step.fun) this.showFunWheel();
    else if (step.wire) this.layWire(step.wire);
    else if (step.tool) {
      this.setTool(step.tool as ToolId);
      this.offerSpot();
    } else if (step.staff) this.hireAll(-1);
    else if (step.cell !== undefined && step.cell >= 0) {
      this.focusLogisticsDepot(step.cell);
    }
  }

  /** The building chosen for a contract already stands where it fits: one tap on "Bauen" is enough. */
  private offerSpot(): void {
    if (!isCityConfirmTool(this.tool) || this.buildsAtOnce) return;
    const city = this.city;
    const isHome = (cell: number): boolean => city.levels[cell]! > 0 && city.zones[cell] === Zone.Residential;
    // Plants belong next to a house that is still without, everything else where supply already reaches
    const plant = this.tool === "power" || this.tool === "water";
    const dark = plant ? city.levels.findIndex((_, cell) => isHome(cell) && city.utility[cell] !== 3) : -1;
    const home = dark >= 0 ? dark : city.levels.findIndex((_, cell) => isHome(cell));
    const near = home >= 0 ? cellCoords(city, home) : worldToCell(city, this.camera.target.x, this.camera.target.z) ?? { x: city.width / 2, y: city.height / 2 };
    let best = -1;
    let least = Infinity;
    for (let index = 0; index < city.roads.length; index += 1) {
      const { x, y } = cellCoords(city, index);
      let far = Math.hypot(x - near.x, y - near.y);
      if (far >= least || !this.canUse(index)) continue;
      if (!([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy)))) continue;
      if (!plant && home >= 0 && !this.ghostSupplied(index)) far += 40;
      if (far >= least) continue;
      best = index;
      least = far;
    }
    if (best < 0) return;
    const cell = cellCoords(city, best);
    const at = cellToWorld(city, cell.x, cell.y);
    const from = Math.min(this.camera.distance, 150);
    // Beside the card with the price and above the open build menu, so the place itself is in view
    const free = window.innerWidth < 860 && window.innerHeight > 520 ? null
      : window.innerHeight <= 520 ? { left: -0.4, right: 0.1, bottom: -0.35, top: 0.1 } : { left: 0.36, right: 0.7, bottom: 0.15, top: 0.55 };
    if (free) this.camera.frame([new THREE.Vector3(at.x, streetY(city, at.x, at.z), at.z)], free, from);
    else this.camera.focusNear(at.x, at.z, from);
    this.placeCityPreview(cell);
  }

  private get wireAge(): string {
    return `${this.city.revision}:${this.city.tick >> 2}`;
  }

  private funHint = localStorage.getItem(FUN_KEY) === "offer";
  private funFound(): void {
    if (!this.funHint) return;
    this.funHint = false;
    localStorage.setItem(FUN_KEY, "found");
    this.coachNow();
  }

  /** What there is to ride, all in one wheel, as a long press on the map shows it place by place. */
  private showFunWheel(): void {
    const { target } = this.camera;
    const cell = worldToCell(this.city, target.x, target.z);
    const harbor = this.city.services.indexOf(ServiceKind.Harbor);
    const lift = this.city.services.indexOf(ServiceKind.SkiLift);
    const items: WheelItem[] = [
      { id: "surf", label: "Surfen", image: "surf", note: "Sofort an die Wellen", onPick: () => this.startSurfing(harbor) },
      { id: "wake", label: "Wakeboard", image: "wake", note: "Hinter dem Boot", onPick: () => this.startWakeboarding(harbor) },
      ...(lift >= 0 ? [{ id: "snow", label: "Snowboard", image: "snow", note: "Oben am Gipfel starten", onPick: () => { pickSort(false); this.startSnowboarding(lift); } }] : []),
      ...(cell ? this.landItems(cell, target).filter((item) => item.id !== "snow" && item.id !== "ski") : []),
    ];
    this.funFound();
    this.wheel.show(window.innerWidth / 2, window.innerHeight / 2, { title: "Was jetzt?", note: "", items });
  }

  private wireMemo = { rev: "", cell: -2, path: null as number[] | null };
  /** The line a building needs for power and water, worked out once per change of the town and every other second. */
  private wireTo(cell: number): number[] | null {
    const memo = this.wireMemo;
    if (memo.rev !== this.wireAge || memo.cell !== cell) {
      this.wireMemo = { rev: this.wireAge, cell, path: cell >= 0 ? supplyPath(this.city, cell) : null };
    }
    return this.wireMemo.path;
  }

  private darkMemo = { rev: "", path: null as number[] | null };
  private darkWire(): number[] | null {
    if (this.darkMemo.rev !== this.wireAge) {
      const young = this.city.levels.reduce((sum, level) => sum + (level > 0 ? 1 : 0), 0) <= 16;
      this.darkMemo = { rev: this.wireAge, path: young ? darkBuilding(this.city)?.path ?? null : null };
    }
    return this.darkMemo.path;
  }

  private connectOffer(index: number): { text: string; label: string } | null {
    if (this.city.levels[index] === 0 || (this.city.utility[index]! & 3) === 3) return null;
    const path = this.wireTo(index);
    if (!path) return null;
    const missing = [(this.city.utility[index]! & POWER_BIT) === 0 ? "Strom" : "", (this.city.utility[index]! & WATER_BIT) === 0 ? "Wasser" : ""].filter(Boolean);
    return { text: `${missing.join(" und ")} ${missing.length > 1 ? "fehlen" : "fehlt"} hier.`, label: `Anschließen · ${path.length * COST.line} €` };
  }

  private layWire(path: number[] | null): void {
    if (!path) return;
    this.applyLocal({ type: "line", cells: path });
  }

  private coach!: Coach;
  /** Step-by-step help for the first contracts of a city. */
  private coachNow(): void {
    const goal = this.city.relaxed || this.playKind === "level" || !this.playing ? null : currentGoal(this.city.goals);
    let step = goal && (goal.bit & COACHED) !== 0 ? goalStep(this.city, goal.bit) : null;
    // A young town with a dark building: that comes first
    if (goal && goal.bit >= 16 && !this.cityPlacement.hasPending && this.tool !== "line") {
      const wire = this.darkWire();
      if (wire) step = { label: `Anschließen · ${wire.length * COST.line} €`, wire };
    }
    // Everybody new finds the rides once
    if (!step && this.funHint && this.playing && this.playKind !== "level") step = { label: "Zeig mir", fun: true };
    this.coach.show(step ? { bit: goal?.bit ?? 0, text: goal?.text ?? "", step, tool: this.tool, placing: this.cityPlacement.hasPending } : null, !goal);
  }

  private setBriefOpen(open: boolean): void {
    this.briefOpen = open;
    this.hud.setBriefOpen(open);
    if (open) {
      this.shrinkCompactHud("brief");
      // The button in the card is only worked out while the card is open
      this.publish(this.currentMeta());
    }
  }

  private setRosterOpen(open: boolean): void {
    if (open) {
      this.life.toggle(false);
      this.cityFb.toggle(false);
        this.familyDir.toggle(false);
      this.orders.toggle(false);
      this.focus = null;
      this.hud.hideInspect();
      this.chatOpen = false;
      this.hud.setChatOpen(false);
      this.shrinkCompactHud("roster");
    }
    this.rosterOpen = open;
    if (open) void this.showAway();
    this.hud.setRosterOpen(open);
  }

  private setChatOpen(open: boolean): void {
    if (open) {
      this.life.toggle(false);
      this.cityFb.toggle(false);
      this.familyDir.toggle(false);
      this.orders.toggle(false);
      this.focus = null;
      this.hud.hideInspect();
      this.rosterOpen = false;
      this.hud.setRosterOpen(false);
      this.chatUnread = 0;
      this.hud.setChatUnread(0);
      this.shrinkCompactHud("chat");
    }
    this.chatOpen = open;
    this.hud.setChatOpen(open);
  }

  private onCompactPanel(panel: "menu" | "demand" | "stats"): void {
    if (!isCompactHud()) return;
    if (panel === "stats") return;
    this.life.toggle(false);
    this.cityFb.toggle(false);
    this.familyDir.toggle(false);
    this.orders.toggle(false);
    this.briefOpen = false;
    this.hud.setBriefOpen(false);
    this.chatOpen = false;
    this.hud.setChatOpen(false);
    this.rosterOpen = false;
    this.hud.setRosterOpen(false);
    this.focus = null;
    this.hud.hideInspect();
    if (panel === "menu") this.hud.setDemandOpen(false);
    if (panel === "demand") this.hud.setMenuOpen(false);
  }

  private shrinkCompactHud(keep: "brief" | "roster" | "chat" | "inspect"): void {
    if (!isCompactHud()) return;
    this.hud.setDemandOpen(false);
    if (keep !== "brief") {
      this.briefOpen = false;
      this.hud.setBriefOpen(false);
    }
    this.hud.setMenuOpen(false);
  }

  private sendChat(value: string): void {
    const text = cleanChat(value);
    if (!text) return;
    if (this.mode !== "multi" || !this.socket) {
      this.flash("Chat gibt es im Koop.");
      return;
    }
    this.socket.emit("chat", { text });
  }

  private loadChat(raw: ChatMessage[] | undefined): void {
    this.chatLog = [];
    this.chatUnread = 0;
    for (const entry of raw ?? []) {
      const message = parseChatMessage(entry);
      if (message) this.receiveChat(message, true);
    }
    this.hud.setChatUnread(0);
    this.hud.setChatMessages(this.chatLog, this.playerId);
  }

  /** 0.139: "Schau hier!" — a marker at the camera spot for everyone (rides on the server chat, throttled). */
  private sendPing(): void {
    if (this.mode !== "multi" || !this.socket) {
      this.flash("Markierungen gibt es im Koop.");
      return;
    }
    const now = performance.now();
    if (now - this.lastPing < 4000) {
      this.flash("Kurz warten – die Markierung ist noch frisch.");
      return;
    }
    this.lastPing = now;
    const cell = worldToCell(this.city, this.camera.target.x, this.camera.target.z);
    if (!cell) return;
    this.socket.emit("chat", { text: `Schau hier! [@${cell.x},${cell.y}]` });
    this.setRosterOpen(false);
  }

  private receiveChat(message: ChatMessage, fromHistory: boolean): void {
    if (this.chatLog.some((entry) => entry.id === message.id)) return;
    this.chatLog.push(message);
    const ping = PING_RE.exec(message.text);
    if (ping && !fromHistory) {
      const at = cellToWorld(this.city, Number(ping[1]), Number(ping[2]));
      this.view.pingAt(at.x, at.z);
      this.seaLayer.sonar(at.x, at.z);
      if (message.playerId === this.playerId) playSfx("event");
      else coopSays(message.name, "Schau hier! Antippen springt hin.", () => { if (this.cityHudShown()) this.camera.lookAt(at.x, at.z); });
    }
    this.hud.setChatMessages(this.chatLog.map((entry) => (PING_RE.test(entry.text) ? { ...entry, text: entry.text.replace(PING_RE, "(Markierung gesetzt)") } : entry)), this.playerId);
    if (!fromHistory && !this.chatOpen && message.playerId !== this.playerId) {
      this.chatUnread += 1;
      this.hud.setChatUnread(this.chatUnread);
      if (!ping) coopSays(message.name, message.text, () => { if (this.cityHudShown()) this.setChatOpen(true); });
    }
  }

  /** The normal city view is on screen: no sport, walk, park or lobby. */
  private cityHudShown(): boolean {
    return document.querySelector("#topbar")?.checkVisibility() ?? false;
  }

  private resetChat(): void {
    this.chatLog = [];
    this.chatUnread = 0;
    this.chatOpen = false;
    this.hud.setChatOpen(false);
    this.hud.setChatMessages([], "");
    this.hud.setChatUnread(0);
    this.hud.setChatEnabled(false, "Chat gibt es im Koop.");
  }

  /** 0.140: Koop-Extras — own build ghost out (throttled), teammates' ghosts in, follow camera. */
  private tickCoop(time: number, dt: number): void {
    if (this.mode !== "multi" || !this.socket) {
      if (this.peerGhosts.size > 0) {
        this.peerGhosts.clear();
        this.view.setPeerGhosts(this.city, []);
      }
      this.followId = null; this.followTruckId = null;
      return;
    }
    if (time - this.peerGhostAt >= 200) {
      const cells = this.cityMove
        ? (this.cityMove.to >= 0 ? [this.cityMove.to] : [this.cityMove.from])
        : this.tool !== "inspect" && !this.walk.active && !this.parkView.isOpen ? this.stroke.slice(0, 48) : [];
      const key = cells.join(",");
      if (key !== this.peerGhostKey || (cells.length > 0 && time - this.peerGhostAt > 2500)) {
        this.peerGhostKey = key;
        this.peerGhostAt = time;
        this.socket.emit("peer", { k: "g", cells });
      }
    }
    if (time - this.peerGhostPaintAt > 150) {
      this.peerGhostPaintAt = time;
      const now = performance.now();
      for (const [id, ghost] of this.peerGhosts) {
        if (now - ghost.at > 5000 || !this.peers.some((peer) => peer.id === id)) {
          this.peerGhosts.delete(id);
          this.peerGhostDirty = true;
        }
      }
      if (this.peerGhostDirty) {
        this.peerGhostDirty = false;
        this.view.setPeerGhosts(this.city, [...this.peerGhosts.values()].map((ghost) => ({ cells: ghost.cells, color: slotColor(ghost.slot) })));
      }
    }
    if (this.followId) {
      const peer = this.peers.find((entry) => entry.id === this.followId);
      if (!peer) {
        this.stopFollow("Die Person ist nicht mehr da – Folgen beendet.");
      } else if (!this.mateCam.active) {
        const k = Math.min(1, dt * 2.5);
        const target = this.camera.target;
        this.camera.lookAt(target.x + (peer.lookX - target.x) * k, target.z + (peer.lookZ - target.z) * k);
      }
    }
  }

  private receivePeer(payload: unknown): void {
    if (!payload || typeof payload !== "object") return;
    const body = payload as { k?: unknown; cells?: unknown; id?: unknown; text?: unknown; playerId?: unknown; name?: unknown; slot?: unknown };
    const playerId = typeof body.playerId === "string" ? body.playerId : "";
    if (!playerId || playerId === this.playerId) return;
    const name = typeof body.name === "string" ? body.name : "Mitspieler";
    const slot = Number.isInteger(body.slot) ? Number(body.slot) : 0;
    if (body.k === "g") {
      const size = this.city.width * this.city.height;
      const cells = Array.isArray(body.cells) ? body.cells.filter((cell): cell is number => Number.isInteger(cell) && cell >= 0 && cell < size).slice(0, 48) : [];
      if (cells.length === 0) this.peerGhosts.delete(playerId);
      else this.peerGhosts.set(playerId, { cells, slot, at: performance.now() });
      this.peerGhostDirty = true;
    } else if (body.k === "r") {
      const word = REACTIONS[Number(body.id)];
      if (word) {
        showCoopChip(name, word, slot, "react");
        playSfx("click");
      }
    } else if (body.k === "h") {
      const { act, cell } = body as { act?: unknown; cell?: unknown };
      if (!Number.isInteger(cell)) return;
      if (act === "room" || act === "ball" || act === "game") {
        if (this.homeView?.active && this.homeView.home.cell === cell) this.homeView.receive(playerId, name, act, body);
      } else if (act === "party") {
        this.partyCall = { name, cell: cell as number, at: performance.now() };
        this.liftInviteAt = 0;
        playSfx("achievement");
      } else if (act === "woo" || act === "yes") this.receiveWoo(act, playerId, name, payload as { to?: unknown; who?: unknown });
      else this.receiveBell(name, act, cell as number);
    } else if (body.k === "m" && typeof body.text === "string") {
      showCoopChip(name, body.text.slice(0, 60), slot, "mile");
    } else if (body.k === "i") {
      const { x, z } = body as { x?: unknown; z?: unknown };
      if (typeof x !== "number" || typeof z !== "number") return;
      this.showSignal(playerId, x, z, name, slot);
      this.called = { name, x, z, at: performance.now() };
      this.liftInviteAt = 0;
      playSfx("achievement");
    } else if (body.k === "v") {
      const { cars } = body as { cars?: unknown };
      if (!Array.isArray(cars)) return;
      this.callLayer.show(playerId, (cars as number[][]).filter((car) => Array.isArray(car) && car.length === 4).slice(0, 5).map(([x, z, yaw, kind]): ShownCar => ({ x: x!, z: z!, yaw: yaw!, kind: kind! })));
    } else if (body.k === "c") {
      const { act, x, z, yaw } = body as { act?: unknown; x?: unknown; z?: unknown; yaw?: unknown };
      if (act === "off" || typeof x !== "number" || typeof z !== "number" || typeof yaw !== "number") return this.dropOfficer(playerId);
      let far = this.farOfficers.get(playerId);
      if (!far) {
        this.farOfficers.set(playerId, (far = new FarOfficer(OFFICER_TALL)));
        this.view.stage.add(far.officer.root);
      }
      if (act === "run" && !this.chaseTold.has(playerId)) {
        this.chaseTold.add(playerId);
        this.flash(`Die Polizei jagt ${name}!`);
      }
      far.hear(x, z, yaw, act as OfficerAct);
    } else if (body.k === "s") {
      const { cell, draft } = body as { cell?: unknown; draft?: unknown };
      if (Number.isInteger(cell)) this.receiveSkateDraft(playerId, name, cell as number, cleanSkateDraft(draft, cell === STREET_BUILD));
    } else if (body.k === "t") {
      const { line, s, dir, speed, stop, off } = body as { line: number; s: number; dir: 1 | -1; speed: number; stop: number; off?: boolean };
      if (this.trainRide.driving && this.trainRide.id === line) return;
      const layer = this.view.trains;
      const now = Date.now() / 1000;
      const last = layer.driven.get(line);
      if (off) {
        layer.driven.delete(line);
        this.trainDrivers.delete(line);
      } else {
        layer.driven.set(line, { s, dir, speed, stop, since: last && last.stop === stop ? last.since : now, at: now });
        this.trainDrivers.set(line, playerId);
      }
    } else if (body.k === "x") {
      this.receiveRace(playerId, name, body as { act?: unknown });
    } else if (body.k === "p" && slot < this.playerSlot) {
      const news = cleanStreetNews(payload, this.city.width * this.city.height);
      if (!news) return;
      this.streetsLed = performance.now();
      this.view.adoptStreets(news);
    } else if (body.k === "d") {
      const next = cleanDevTune((body as { tune?: unknown }).tune);
      if ((body as { money?: unknown }).money === true) this.flash(`${name}: +50.000 € im Dev-Menü.`);
      else if (JSON.stringify(next) !== JSON.stringify(devTune()) && performance.now() - this.tuneTold > 20_000) {
        this.tuneTold = performance.now();
        this.flash(typeof body.name === "string" ? `${name} stellt im Dev-Menü Wellen, Uhrzeit oder Wetter um.` : "In dieser Stadt ist im Dev-Menü etwas umgestellt.");
      }
      this.useTune(next);
      const { go } = body as { go?: unknown };
      if (Number.isInteger(go)) this.view.surfWaves.sims[go as number]?.sendWave();
    } else if (body.k === "w" && slot < this.playerSlot) {
      const sim = this.view.surfWaves.sims[Number(body.id)];
      const waves = (body as { waves?: unknown }).waves;
      if (sim && Array.isArray(waves)) sim.adopt(waves as number[], this.surfRide.active && this.surfRide.state.mode !== "paddling");
    }
  }

  private sendReaction(id: number): void {
    const word = REACTIONS[id];
    if (!word) return;
    if (this.mode !== "multi" || !this.socket) {
      this.flash("Reaktionen gehen im Koop-Spiel an alle im Raum.");
      return;
    }
    const now = performance.now();
    if (now - this.lastReactAt < 1200) return;
    this.lastReactAt = now;
    this.socket.emit("peer", { k: "r", id });
    showCoopChip(this.hud.playerName() || "Du", word, this.playerSlot, "react");
  }

  /** A short note for teammates ("hat Schule gebaut"); the server throttles to one per 15 s. */
  private noteMilestone(text: string): void {
    if (this.mode !== "multi" || !this.socket) return;
    const now = performance.now();
    if (now - this.lastMilestoneAt < 15_000) return;
    this.lastMilestoneAt = now;
    this.socket.emit("peer", { k: "m", text });
  }

  private toggleFollow(id: string): void {
    if (this.followId === id) {
      this.stopFollow("Folgen beendet.");
      return;
    }
    const peer = this.peers.find((entry) => entry.id === id);
    if (!peer) {
      this.flash("Die Person ist gerade nicht da.");
      return;
    }
    this.followId = id;
    this.rosterSig = "";
    if (!this.followStopArmed) {
      this.followStopArmed = true;
      const stop = (): void => {
        // From behind and from their eyes a drag only turns the picture
        if (this.followId && !this.mateCam.active) this.stopFollow("Folgen beendet – du steuerst wieder selbst.");
      };
      this.canvas.addEventListener("pointerdown", stop, { capture: true });
      this.canvas.addEventListener("wheel", stop, { capture: true, passive: true });
      window.addEventListener("keydown", (event) => {
        if (event.code === "Escape" && this.mateCam.active) this.stopFollow("Folgen beendet.");
        else if (!(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) stop();
      });
    }
    this.setRosterOpen(false);
    if (this.walk.active) this.walk.exit();
    this.mateShown = id;
    this.stepMate(0);
  }

  private readonly mateCam = new MateCam();
  readonly surfReportReady = Object.assign(surfReport, {
    read: () => { const { sims, sea, place } = this.view.surfWaves; return readSeaReport(sims, sea, place); },
    pick: (x: number, z: number) => this.camera.lookAt(x, z),
  });
  /** Friend whose card is open. */
  private mateShown: string | null = null;
  private readonly mateCard = new MateCard({
    follow: () => { if (this.mateShown) this.toggleFollow(this.mateShown); },
    jump: () => { if (this.mateShown) this.jumpToMate(this.mateShown); },
    stop: () => {
      if (this.followId) this.stopFollow();
      this.mateShown = null;
    },
    view: (view) => this.mateCam.pick(view),
    build: (on) => {
      if (!this.mateShown) return;
      this.letBuild(this.mateShown, on);
      const name = this.peers.find((peer) => peer.id === this.mateShown)?.name ?? "";
      this.flash(on ? `${name} darf jetzt mitbauen.` : `${name} ist wieder zu Gast.`);
    },
    woo: () => {
      const id = this.mateShown;
      if (!id || !this.profileId) return;
      this.wooed = { id, at: performance.now() };
      this.woo("woo", id);
      playSfx("click");
      this.flash("Du hast gefragt. Jetzt heißt es warten …");
    },
  });

  /** A friend in the city was tapped: card with "Folgen". */
  private mateTap(event: PointerEvent): boolean {
    if (this.mode !== "multi" || this.followId) return false;
    const touch = event.pointerType !== "mouse";
    const id = this.view.peerFigures.pick(this.camera.camera, event.clientX, event.clientY, this.canvas.getBoundingClientRect(), touch ? 34 : 24);
    if (!id || !this.peers.some((peer) => peer.id === id)) {
      this.mateShown = null;
      return false;
    }
    playSfx("click");
    this.hud.hideInspect();
    this.focus = null;
    this.mateShown = id;
    return true;
  }

  /** Card of the friend and the camera behind or in them. */
  private stepMate(dt: number): void {
    const riding = this.walk.active || this.surfRide.active || this.waterRide.active || this.landOn || this.trainRide.active || this.snowboardRide.active || this.skateRide.active || this.wakeboardRide.active || this.pitbikeRide.active || this.excavatorRide.active || this.plane.active || this.balloon.active;
    if (this.followId && riding) this.stopFollow();
    const id = this.followId ?? this.mateShown;
    const peer = id ? this.peers.find((entry) => entry.id === id) : undefined;
    if (!peer || !this.playing || (riding && !this.walk.active)) {
      if (this.mateCard.open) this.mateCard.hide();
      if (!peer) this.mateShown = null;
      this.endMateCam();
      return;
    }
    const mate = this.view.peerFigures.watch(peer.id);
    this.mateCard.show({ name: peer.name, doing: peer.doing ?? "", following: this.followId !== null, view: this.mateCam.views.id, seen: mate !== null, heart: this.heartOf(peer), build: this.buildRight(peer.id) });
    if (!this.followId || !mate || this.mateCam.views.id === "top") {
      this.endMateCam();
      return;
    }
    this.mateCam.start();
    document.body.classList.add("mate-cam");
    this.view.peerFigures.hidden = this.mateCam.views.id === "ego" ? peer.id : null;
    this.mateCam.step(dt, mate, (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y), this.camera.camera.aspect, (x, y, z, yaw, pitch, fov, roll) => this.camera.setWalkPose(x, y, z, yaw, pitch, fov, roll));
  }

  /** Only who belongs here gives a visitor the right to build, or takes it back. */
  private buildRight(id: string): "give" | "take" | null {
    const player = this.netPeers.find((entry) => entry.id === id);
    if (this.mode !== "multi" || this.guest || this.netPeers.find((entry) => entry.id === this.playerId)?.helper) return null;
    return player?.guest ? "give" : player?.helper ? "take" : null;
  }

  private endMateCam(): void {
    if (!this.mateCam.active) return;
    this.mateCam.stop();
    this.view.peerFigures.hidden = null;
    document.body.classList.remove("mate-cam");
    if (!this.walk.active) this.camera.endWalk();
  }

  private stopFollow(message?: string): void {
    if (!this.followId) return;
    this.followId = null;
    this.mateShown = null;
    this.endMateCam();
    this.rosterSig = "";
    if (message) this.flash(message);
  }

  private focusPlayer(id: string): void {
    const peer = this.peers.find((entry) => entry.id === id);
    if (!peer) {
      this.flash("Die Person ist gerade nicht da.");
      return;
    }
    this.camera.lookAt(peer.lookX, peer.lookZ);
    this.setRosterOpen(false);
    this.flash(`${peer.name} ist hier.`);
  }

  private paintCloud(): void {
    if (this.profileId) this.hud.setCloud(this.cloudStatus);
  }

  /** New look, name or cities came from another device. */
  private cloudChanged(): void {
    const profile = this.profileId ? listProfiles(localStorage).find((entry) => entry.id === this.profileId) : null;
    if (!profile) return;
    this.hud.setProfiles(listProfiles(localStorage), profile.id);
    this.hud.setPlayerName(profile.name);
    this.hud.setLevelUnlock(loadUnlockedLevel(profile.id), this.levelId || null);
    void this.refreshLobby();
  }

  private async openProfile(key: string): Promise<string | null> {
    const found = await this.cloud.adopt(key);
    if (typeof found === "string") {
      return {
        bad_code: "Dieses Profil gibt es nicht mehr.",
        missing: "Dieses Profil gibt es nicht mehr.",
        full: "Auf diesem Gerät sind schon zu viele Profile. Entferne zuerst eins davon.",
        offline: "Der Server antwortet gerade nicht. Versuch es gleich noch einmal.",
      }[found];
    }
    this.pickProfile(found.id);
    return null;
  }

  private bootProfiles(): void {
    const migrated = migrateLegacyName(localStorage);
    if (migrated) adoptLegacyLibrary(localStorage, migrated.id);
    const e2e = new URLSearchParams(location.search).has("e2e");
    if (e2e && listProfiles(localStorage).length === 0) {
      const created = createProfile(localStorage, "Test");
      if (created) adoptLegacyLibrary(localStorage, created.id);
    }
    this.hud.showNameGate(false);
    this.hud.setLobby(true);
    const profiles = listProfiles(localStorage);
    if (e2e && profiles[0]) {
      this.pickProfile(profiles[0].id);
      return;
    }
    this.showProfilePicker();
  }

  private showProfilePicker(): void {
    const profiles = listProfiles(localStorage);
    if (profiles.length === 0 && !new URLSearchParams(location.search).has("e2e")) showIntro(() => document.querySelector<HTMLButtonElement>("#profile-new-btn")?.click());
    this.hud.setLobby(true);
    this.hud.setLobbyStage("profiles");
    this.hud.setProfiles(profiles, this.profileId);
    this.hud.setProfileError("");
    this.hud.setLobbyBackVisible(this.playing);
    void this.loadOpenProfiles();
  }

  private async loadOpenProfiles(): Promise<void> {
    try {
      const response = await fetch(apiUrl("/api/profiles"), { cache: "no-store" });
      const list = (await response.json()) as OpenProfile[];
      if (response.ok && Array.isArray(list)) this.hud.setProfiles(listProfiles(localStorage), this.profileId, showsTests() ? list : list.filter((entry) => !isTestName(String((entry.profile as { name?: unknown }).name ?? ""))));
    } catch {
      /* offline: the profiles on this device are there anyway */
    }
  }

  private async shareAll(): Promise<void> {
    for (const profile of listProfiles(localStorage)) {
      if (this.playing) return;
      await this.cloud.sync(profile.id);
    }
    if (!this.profileId && !this.playing) await this.loadOpenProfiles();
  }

  /** Cities that exist only on this device go to the server, where everybody sees them. Each is offered once. */
  private async shareCities(): Promise<void> {
    for (const profile of listProfiles(localStorage)) {
      for (const slot of listCitySlots(localStorage, profile.id)) {
        if (this.playing) return;
        if (this.lastRoomCodes.includes(slot.id) || this.sharedCities.has(slot.id) || !this.mayAutoPush(slot.id)) continue;
        this.sharedCities.add(slot.id);
        const save = loadCitySlot(slot.id, localStorage);
        // Deleted by somebody: the copy on this device stays, but does not come back for all
        if (save) await this.pushCityToServer(save, true);
      }
    }
  }

  private pickProfile(id: string): void {
    const profile = setActiveProfile(localStorage, id);
    if (!profile) {
      this.hud.setProfileError("Dieses Profil gibt es nicht mehr.");
      this.showProfilePicker();
      return;
    }
    adoptLegacyLibrary(localStorage, profile.id);
    this.applyProfile(profile);
  }

  private makeProfile(name: string, avatar?: AvatarConfig): void {
    const profile = createProfile(localStorage, name, avatar);
    if (!profile) {
      const reason = !name.trim()
        ? "Bitte einen Namen eingeben."
        : "Mehr Profile passen auf diesem Gerät nicht.";
      this.hud.setProfileError(reason);
      return;
    }
    if (listProfiles(localStorage).length === 1) {
      adoptLegacyLibrary(localStorage, profile.id);
      // Somebody new does not know the old version either
      skipNews();
      localStorage.setItem(FUN_KEY, "offer");
      this.funHint = true;
    }
    this.hud.setProfileError("");
    this.applyProfile(profile);
  }

  private removeProfile(id: string): void {
    void this.cloud.hide(id);
    const result = deleteProfile(localStorage, id);
    if (!result.deleted) return;
    if (this.profileId === id || result.wasActive) {
      this.profileId = null;
    }
    this.hud.setProfileError("");
    this.showProfilePicker();
    this.flash("Profil gelöscht.");
  }

  private updateCurrentProfileAvatar(avatar: AvatarConfig): void {
    if (!this.profileId) return;
    const updated = updateProfileAvatar(localStorage, this.profileId, avatar);
    if (!updated) return;
    this.hud.setProfiles(listProfiles(localStorage), updated.id);
    this.cloud.touchProfile(updated.id);
    if (this.socket?.connected) this.socket.emit("look", { avatar: this.ownAvatar() });
    this.flash("Charakter gespeichert.");
  }

  private applyProfile(profile: PlayerProfile): void {
    this.profileId = profile.id;
    wallet.use(profile.id, { send: (id, body) => this.cloud.wallet(id, body) });
    this.hud.setPlayerName(profile.name);
    this.hud.setLobby(true);
    this.hud.setLobbyStage("cities");
    this.hud.setProfiles(listProfiles(localStorage), profile.id);
    this.hud.setProfileStats(profileStats(localStorage, profile));
    this.hud.setLobbyBackVisible(this.playing);
    this.hud.setLevelUnlock(loadUnlockedLevel(profile.id), this.levelId || null);
    this.hud.setRoomName(suggestCityName(this.knownCodes()));
    this.hud.setContinueVisible(this.currentProfileCities().length > 0);
    this.paintCloud();
    void this.cloud.sync(profile.id);
    void this.refreshLobby();
    this.tellNews();
  }

  private refreshProfileStats(): void {
    const profile = this.profileId ? listProfiles(localStorage).find((entry) => entry.id === this.profileId) : null;
    this.hud.setProfileStats(profile ? profileStats(localStorage, profile) : null);
  }

  private joinByCode(raw: string): void {
    const code = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24);
    if (code.length < 2) {
      // 0.138.1: say what is wrong — empty field vs. a code that is too short or only special characters.
      const text = raw.trim()
        ? "Der Code ist zu kurz — mindestens zwei Buchstaben oder Ziffern."
        : "Bitte einen Raumcode oder Stadtnamen zum Beitreten eingeben.";
      this.flash(text);
      this.hud.setLobbyLoading(false, text);
      return;
    }
    this.pendingVoyageId = code;
    if (!this.beginLobbyLoad("join")) return;
    this.join(code, this.hud.playerName());
  }

  /** 0.140: the sea chart shows the real island and crossfades once the city has rendered. */
  private stepVoyage(): void {
    if (!voyageActive()) return;
    const lobby = document.getElementById("lobby");
    const inGame = this.cityReady && this.playing && (!lobby || lobby.hidden) && !this.lobbyBusy;
    if (!inGame) return;
    if (voyageNeedsIsland()) {
      const { width, height } = this.city;
      // 0.141: same land mask as the ground mesh (water = sea; beach and land count as land).
      setVoyageIsland((x, y) => !isWater(this.city, y * width + x), width, height);
      this.cacheIslandOutline(this.activeCityId || this.room);
      this.cacheIslandOutline(this.voyageKey);
      this.showCityFacts(this.city, [this.activeCityId || this.room, this.voyageKey]);
    }
    voyageArrive();
    if (!voyageHolding() && this.waveNext) this.publish();
  }

  /**
   * 0.141.1: show the island outline right when the voyage starts, not only once the city snapshot is
   * in. Source: the outline cached from the last visit, else the local save of that city (decoded in
   * idle time so the chart animation is not stalled). The loaded city corrects it later if needed.
   */
  private factsFromSummary(population: number, funds: number, tick?: number): VoyageFact[] {
    const pop = Math.max(0, Math.round(population));
    const day = typeof tick === "number" ? Math.floor(Math.max(0, tick) / DAY_TICKS) + 1 : null;
    if (pop <= 0 && (day === null || day <= 1)) return [{ label: "", value: "Neue Insel" }];
    const num = new Intl.NumberFormat("de-DE");
    const f = Math.round(funds);
    const money = Math.abs(f) >= 1_000_000
      ? (f / 1_000_000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Mio. €"
      : num.format(f) + " €";
    const out: VoyageFact[] = [
      { label: "Rang", value: RANKS[rankFor(pop)]?.name ?? "Außenposten" },
      { label: "Einwohner", value: num.format(pop) },
      { label: "Kasse", value: money },
    ];
    if (day !== null) out.push({ label: "Tag", value: num.format(day) });
    return out;
  }

  private showEarlyIsland(key: string): void {
    this.voyageKey = key;
    if (key === "new") {
      setVoyageFacts([{ label: "", value: "Neue Insel" }]);
      return;
    }
    const ids = key === "join" || key.startsWith("level-") ? [this.pendingVoyageId, key] : [key];
    let factsShown = false;
    for (const id of ids) {
      if (!id) continue;
      if (!factsShown) {
        try {
          const facts = localStorage.getItem("cityline.facts." + id);
          if (facts) {
            const parsed = JSON.parse(facts) as VoyageFact[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setVoyageFacts(parsed);
              factsShown = true;
            }
          }
        } catch {
          /* storage blocked or broken entry */
        }
      }
      if (!factsShown) {
        try {
          const save = loadCitySlot(id, localStorage);
          if (save?.meta) {
            setVoyageFacts(this.factsFromSummary(save.meta.stats?.population ?? 0, save.meta.funds ?? 0, save.meta.tick));
            factsShown = true;
          }
        } catch {
          /* ignore */
        }
      }
      if (!factsShown) {
        const roomMeta = this.lobbyRoomMeta.get(id);
        if (roomMeta) {
          setVoyageFacts(this.factsFromSummary(roomMeta.population, roomMeta.funds, roomMeta.tick));
          factsShown = true;
        }
      }
      try {
        const cached = localStorage.getItem("cityline.coast." + id);
        if (cached && cached.startsWith("M")) {
          showVoyagePath(cached);
          return;
        }
      } catch {
        /* storage blocked */
      }
      const run = (): void => {
        if (!voyageActive() || voyageIslandShown()) return;
        try {
          const save = loadCitySlot(id, localStorage);
          const city = save ? saveToCity(save) : null;
          if (!city) return;
          const { width, height } = city;
          const d = coastPath((x, y) => !isWater(city, y * width + x), width, height);
          if (!d) return;
          showVoyagePath(d);
          this.cacheIslandOutline(id);
          this.showCityFacts(city, [id]);
        } catch {
          /* broken save: the snapshot will draw the island */
        }
      };
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) ric(run, { timeout: 250 });
      else window.setTimeout(run, 0);
      return;
    }
  }

  /** 0.143: key facts of a city for the loading sign; a fresh, empty island just says "Neue Insel". */
  private cityFacts(city: CityState): VoyageFact[] {
    const stats = buildMeta(city).stats;
    const population = Math.max(0, Math.round(stats.population));
    const day = Math.floor(Math.max(0, city.tick) / DAY_TICKS) + 1;
    if (population <= 0 && day <= 1) return [{ label: "", value: "Neue Insel" }];
    const num = new Intl.NumberFormat("de-DE");
    const funds = Math.round(stats.funds);
    const money = Math.abs(funds) >= 1_000_000
      ? (funds / 1_000_000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Mio. €"
      : num.format(funds) + " €";
    return [
      { label: "Rang", value: RANKS[rankFor(population)]?.name ?? "Außenposten" },
      { label: "Einwohner", value: num.format(population) },
      { label: "Kasse", value: money },
      { label: "Tag", value: num.format(day) },
    ];
  }

  private showCityFacts(city: CityState, ids: (string | null | undefined)[]): void {
    let facts: VoyageFact[];
    try {
      facts = this.cityFacts(city);
    } catch {
      return;
    }
    setVoyageFacts(facts);
    for (const id of ids) {
      if (!id || id === "new" || id === "join" || id.startsWith("level-")) continue;
      try {
        localStorage.setItem("cityline.facts." + id, JSON.stringify(facts));
      } catch {
        /* storage full or blocked */
      }
    }
  }

  private cacheIslandOutline(id: string | null | undefined): void {
    const d = voyageIslandPath();
    if (!id || id === "new" || !d) return;
    try {
      localStorage.setItem("cityline.coast." + id, d);
    } catch {
      /* storage full or blocked */
    }
  }

  private beginLobbyLoad(key: string, patience = 30_000): boolean {
    if (this.lobbyBusy) return false;
    this.lobbyBusy = true;
    this.lobbyLoadGen += 1;
    const gen = this.lobbyLoadGen;
    showArrival(this.arrivalName(key), 1);
    // 0.139: Ticket → Seekarte → Insel; the build-up wave waits for it.
    playVoyage(key === "new" ? "Neue Stadt" : key === "join" ? "Koop-Stadt" : this.arrivalName(key), () => {
      if (this.waveNext) this.publish();
    });
    this.showEarlyIsland(key);
    this.hud.setLobbyLoading(true, "Lädt…", key);
    window.clearTimeout(this.lobbyLoadTimer);
    this.lobbyLoadTimer = window.setTimeout(() => {
      if (gen !== this.lobbyLoadGen) return;
      this.joinIntent = null;
      this.leaveSocket();
      this.endLobbyLoad("Start hat zu lange gedauert. Bitte noch einmal tippen.");
    }, patience);
    return true;
  }

  private endLobbyLoad(error?: string): void {
    if (error) stopVoyage();
    if (!this.lobbyBusy && !error) {
      this.hud.setLobbyLoading(false);
      return;
    }
    window.clearTimeout(this.lobbyLoadTimer);
    this.lobbyLoadTimer = 0;
    this.lobbyBusy = false;
    this.lobbyLoadGen += 1;
    this.hud.setLobbyLoading(false, error);
    if (error) this.flash(error);
  }

  private thumb: { city: string; url: string; at: number } | null = null;

  /**
   * Picture of the city for the lists. Reading it back from the graphics card stops the game for a moment: not while
   * somebody rides or walks (the view from the seat is no picture of the city either), and rarely on its own.
   */
  private captureCityThumb(auto = false): string | undefined {
    const city = `${this.mode}|${this.room}|${this.activeCityId}`;
    const last = this.thumb?.city === city ? this.thumb : null;
    const busy = this.walk.active || this.ridePose() !== null || this.surfRide.active || this.wakeboardRide.active || this.waterRide.active || this.landRide.active || this.trainRide.active || this.parkView.isOpen;
    if (last && (busy || performance.now() - last.at < (auto ? 180_000 : 4000))) return last.url;
    const url = this.view.captureThumb(this.camera.camera) ?? undefined;
    if (url) this.thumb = { city, url, at: performance.now() };
    return url;
  }

  /** Push a small lobby screenshot so others see the live city with a preview. */
  private publishRoomThumb(auto = false): void {
    if (this.mode !== "multi" || !this.socket || this.playKind === "level") return;
    const before = this.thumb?.url;
    const thumb = this.captureCityThumb(auto);
    // The same picture need not go out again
    if (!thumb || (auto && thumb === before)) return;
    this.socket.emit("roomThumb", { thumb });
  }

  private cityPushBody(save: CitySave, auth: { key: string; rev: string } | null): Record<string, unknown> {
    const body: Record<string, unknown> = { ...save };
    if (auth) {
      body.ownerKey = auth.key;
      body.rev = auth.rev;
    }
    return body;
  }

  private enterLocalPlay(id: string): void {
    this.joinIntent = null;
    this.leaveSocket();
    this.clearLevel();
    this.mode = "single";
    this.playing = true;
    this.activeCityId = id;
    this.resetUiForCityChange();
    this.hud.setRoomName(id);
    this.startArrival(id);
    saveLastRoomName(id);
    this.hud.setJoined(false);
    this.hud.setMode("Koop-Raum (allein, Server offline)");
    this.hud.setPlayers("");
    this.hud.setLobby(false);
    this.hud.setLobbyBackVisible(true);
    this.beginSession(false);
    this.rememberWorker(true);
    this.setTool("inspect");
    this.frameOpening();
    this.lastSave = performance.now();
    void this.refreshLobby();
  }

  private acceptName(value: string): void {
    const clean = savePlayerName(value);
    if (!clean) {
      this.hud.showNameGate(true);
      this.hud.setGateError("Bitte einen Namen eingeben.");
      return;
    }
    this.hud.setGateError("");
    this.hud.showNameGate(false);
    if (!this.profileId) this.makeProfile(clean);
    else {
        this.hud.setPlayerName(clean);
      if (!this.playing) {
        this.hud.setLobby(true);
        this.hud.setLobbyStage("cities");
        void this.refreshLobby();
      }
    }
  }

  private openLobby(fromLevelEnd = false): void {
    this.lookCard.close();
    this.roadCard.close();
    this.exitSpecialModes({ clearDitching: false, closePark: false });
    if (this.playing && this.persistActiveCity() && this.profileId && this.activeCityId) {
      this.cloud.citySaved(this.profileId, this.activeCityId, true);
    }
    if (!this.profileId) {
      this.showProfilePicker();
      return;
    }
    this.hud.setLobby(true);
    this.hud.setLobbyStage("cities");
    this.hud.setLobbyBackVisible(this.playing && (!fromLevelEnd || !this.levelSettled));
    this.hud.setLevelUnlock(loadUnlockedLevel(this.profileId), this.levelId || null);
    this.refreshProfileStats();
    if (!fromLevelEnd) this.hud.setRoomName(suggestCityName(this.knownCodes()));
    if (fromLevelEnd) this.hud.hideLevelEnd();
    if (this.playKind === "level" && this.mode === "single" && !this.levelSettled) this.rememberWorker(false);
    void this.refreshLobby();
  }

  /** Once per version, after logging in. Test runs stay undisturbed. */
  private tellNews(): void {
    if (!new URLSearchParams(location.search).has("e2e")) showNews(allNews);
  }

  private closeLobby(): void {
    // 0.138.1: nothing loaded yet → stay in the menu (never drop onto the empty island).
    if (!this.playing) {
      this.hud.setLobbyStage(this.profileId ? "cities" : "profiles");
      return;
    }
    this.hud.setLobby(false);
    if (this.playKind === "level" && this.mode === "single" && !this.levelSettled) this.rememberWorker(true);
  }

  private async refreshLobby(): Promise<void> {
    const local = this.currentProfileCities().map((slot) => ({
      code: slot.id,
      name: slot.name,
      players: 0,
      population: slot.population,
      funds: slot.funds,
      level: null as number | null,
      savedAt: slot.savedAt,
      thumb: slot.thumb,
      backup: slot.backup,
    }));
    // Full at once with the cities of the last visit; the answer of the server only corrects it
    if (this.lobbyRooms.length === 0) {
      this.lobbyRooms = mergeRoomLists(local, lastLobby());
      if (this.lobbyRooms.length > 0) this.hud.setRooms(this.listedRooms());
    }
    let remote: RoomListEntry[] = [];
    let online: OnlinePlayerEntry[] = [];
    try {
      const [rooms, players, host] = await Promise.all([
        fetch(apiUrl("/api/rooms"), { cache: "no-store" }).then((response) => response.json() as Promise<RoomListEntry[]>),
        fetch(apiUrl("/api/players"), { cache: "no-store" }).then((response) => response.json() as Promise<OnlinePlayerEntry[]>).catch(() => [] as OnlinePlayerEntry[]),
        isDevServer ? fetch(apiUrl("/api/host")).then((response) => response.json() as Promise<{ urls: string[] }>) : { urls: [] as string[] },
        this.loadLastPlayed(),
      ]);
      remote = rooms;
      keepLobby(rooms);
      online = Array.isArray(players) ? players : [];
      this.lastRoomCodes = rooms.map((entry) => entry.code);
      // Ready-made towns are safe on the server; old copies only fill up this device
      for (const room of rooms) {
        if (readyTown(room.code) && room.population > 0 && room.code !== this.activeCityId && loadCitySlot(room.code, localStorage)) deleteCitySlot(room.code, localStorage, this.profileId ?? undefined);
      }
      void this.shareCities();
      this.lastRooms = rooms.map((entry) => ({ code: entry.code, players: entry.players, population: entry.population }));
      if (isDevServer) {
        const localHost = host.urls.length > 0 ? host.urls.join(", ") : `http://${location.host}`;
        this.hud.setHost(`Im gleichen Netzwerk öffnen andere Geräte ${localHost}. Aus einem anderen WLAN ist dieser Rechner nicht erreichbar.`);
      } else {
        this.hud.setHost("");
      }
    } catch {
      this.hud.setHost(isDevServer ? "Der Koop-Server antwortet nicht. Eine lokale Stadt geht trotzdem. Koop braucht den Server auf diesem Rechner, Port 8787." : "Der Koop-Server antwortet gerade nicht. Eine lokale Stadt geht trotzdem.");
    }
    this.lobbyRooms = mergeRoomLists(local, remote).map((room) => ({ ...room, hosts: online.filter((entry) => entry.code === room.code).map((entry) => entry.name) }));
    const mergedRooms = this.listedRooms();
    this.lobbyRoomMeta.clear();
    for (const room of mergedRooms) {
      this.lobbyRoomMeta.set(room.code, { population: room.population, funds: room.funds });
    }
    // Auf der Karte „Jetzt online“ steht, wer gerade in der Stadt spielt.
    this.hud.setRooms(mergedRooms);
    this.hud.setLobbyPlayers(this.buildLobbyPlayers(online));
    this.hud.setAway(awayFriends(this.lastPlayed, [this.myName(), ...online.map((entry) => entry.name)]));
    this.hud.setContinueVisible(local.length > 0);
    this.refreshProfileStats();
  }

  private lastPlayed: LastPlayed[] = [];
  private playedAt = 0;

  private async loadLastPlayed(): Promise<void> {
    try {
      const list = (await (await fetch(apiUrl("/api/seen"), { cache: "no-store" })).json()) as LastPlayed[];
      if (Array.isArray(list)) this.lastPlayed = showsTests() ? list : list.filter((entry) => !isTestName(entry.name));
    } catch {
      // Offline, or an older server
    }
  }

  /** Friends can see when one played last. */
  private tellPlaying(pause: number): void {
    if (!this.playing || !this.profileId || document.body.dataset.lobby === "open" || performance.now() - this.playedAt < pause) return;
    this.playedAt = performance.now();
    this.cloud.seen(this.profileId, this.cityLabel());
  }

  private async showAway(): Promise<void> {
    await this.loadLastPlayed();
    this.hud.setAway(awayFriends(this.lastPlayed, [this.myName(), ...this.peers.map((peer) => peer.name)]));
  }

  private buildLobbyPlayers(online: OnlinePlayerEntry[]): LobbyPlayerCard[] {
    const profiles = listProfiles(localStorage);
    const selfName = (this.hud.playerName() || profiles.find((entry) => entry.id === this.profileId)?.name || "").trim();
    const selfKey = selfName.toLocaleLowerCase("de-DE");
    const profileByName = new Map(
      profiles.map((profile) => [profile.name.toLocaleLowerCase("de-DE"), profile] as const),
    );
    rememberPlayers(localStorage, online.map((entry) => entry.name));
    const shown = (name: string): boolean => showsTests() || name.toLocaleLowerCase("de-DE") === selfKey || !isTestName(name);
    const seen = listSeenPlayers(localStorage).filter(shown);
    const cards = new Map<string, LobbyPlayerCard>();

    for (const entry of online.filter((who) => shown(who.name))) {
      const key = entry.name.toLocaleLowerCase("de-DE");
      const profile = profileByName.get(key);
      cards.set(key, {
        name: entry.name,
        online: true,
        city: entry.city,
        code: entry.code,
        players: entry.players,
        color: profile?.color,
        self: key === selfKey,
      });
    }

    for (const profile of profiles) {
      const key = profile.name.toLocaleLowerCase("de-DE");
      if (cards.has(key)) continue;
      cards.set(key, {
        name: profile.name,
        online: false,
        color: profile.color,
        self: key === selfKey,
      });
    }

    for (const name of seen) {
      const key = name.toLocaleLowerCase("de-DE");
      if (cards.has(key)) continue;
      cards.set(key, { name, online: false, self: key === selfKey });
    }

    return [...cards.values()].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (a.self !== b.self) return a.self ? -1 : 1;
      return a.name.localeCompare(b.name, "de");
    });
  }

  /** The list as it was last shown, and cities on their way out: their cards go at once, not only when the server has answered. */
  private lobbyRooms: RoomCard[] = [];
  private readonly goneCities = new Set<string>();

  /** Cities for the lobby: without deleted ones and without those that bots only test with. */
  private listedRooms(): RoomCard[] {
    const all = showsTests();
    const own = all ? null : new Set(listCitySlots(localStorage, this.profileId ?? undefined).map((slot) => slot.id));
    return this.lobbyRooms.filter((room) => !this.goneCities.has(room.code) && (all || !isTestName(room.name || room.code, own!.has(room.code))));
  }

  /** The city behind the menu is about to be deleted: get out of it first, or the server says it is still in use. */
  private quitCity(code: string): void {
    if (this.activeCityId !== code && !(this.mode === "multi" && this.room === code)) return;
    this.playing = false;
    if (this.mode === "multi") this.leave();
    this.activeCityId = null;
    this.rememberWorker(false);
    this.hud.setLobbyBackVisible(false);
  }

  private async requestCityDelete(code: string, key: string | undefined): Promise<string> {
    // Leaving takes the server a moment
    for (let turn = 0; ; turn += 1) {
      const response = await fetch(apiUrl(`/api/cities/${encodeURIComponent(code)}`), { method: "DELETE", headers: key ? { "X-Owner-Key": key } : {} });
      const body = (await response.json()) as { ok?: boolean; reason?: string };
      if (response.ok && body.ok) return "ok";
      if (body.reason !== "in_use" || turn >= 3) return body.reason ?? "rejected";
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }

  private async deleteSavedCity(code: string, question = `Stadt „${code}“ wirklich löschen? Das gilt lokal und auf dem Server.`, done = `„${code}“ ist gelöscht.`): Promise<void> {
    // Test phase: anyone may delete any city; only ask so clicks are intentional.
    if (!window.confirm(question)) return;
    // Stop autosave from recreating the slot before the server delete finishes (B5).
    this.quitCity(code);
    const authBeforeDelete = loadCityAuth(code, localStorage);
    deleteCitySlot(code, localStorage, this.profileId ?? undefined);
    if (this.profileId) this.cloud.cityDeleted(this.profileId, code);
    deleteCityAuth(code, localStorage);
    forgetCoopJoined(code, localStorage);
    this.serverSyncBlocked.delete(code);
    this.goneCities.add(code);
    this.hud.setRooms(this.listedRooms());
    this.hud.setSaveNote(`„${code}“ wird gelöscht …`);
    let result = "offline";
    try {
      result = await this.requestCityDelete(code, authBeforeDelete?.key);
    } catch {
      /* said below */
    }
    this.goneCities.delete(code);
    await this.refreshLobby();
    this.hud.setSaveNote(
      result === "ok" || result === "missing" ? done
        : result === "in_use" ? `In „${code}“ spielt gerade noch jemand. Löschen geht, sobald alle raus sind.`
          : result === "offline" ? `„${code}“ ist auf diesem Gerät gelöscht. Der Server war nicht erreichbar.`
            : `„${code}“ ließ sich nicht vom Server löschen.`,
    );
  }

  private async saveCurrentCity(): Promise<void> {
    if (this.playKind === "level") {
      this.hud.setSaveNote("Im Level-Modus gibt es keinen Speicherstand.");
      return;
    }
    if (!this.activeCityId) {
      const id = allocateCityCode(this.hud.roomName(), this.knownCodes());
      if (!id) {
        this.hud.setSaveNote("Der Name braucht mindestens zwei Buchstaben oder Ziffern.");
        return;
      }
      this.activeCityId = id;
      this.hud.setRoomName(id);
    }
    const existing = loadCitySlot(this.activeCityId, localStorage);
    const typed = this.hud.roomName().trim();
    const display = existing?.name || typed || this.activeCityId;
    if (!this.persistActiveCity(display)) {
      this.hud.setSaveNote("Diese Stadt wurde nicht überschrieben.");
      return;
    }
    const save = loadCitySlot(this.activeCityId, localStorage);
    const pushed = save && this.mode === "single" && !this.serverSyncBlocked.has(this.activeCityId)
      ? await this.pushCityToServer(save)
      : { code: null, reason: this.mode === "multi" ? "multi" : "stale" };
    const code = pushed.code;
    if (!code) {
      this.hud.setSaveNote(pushed.reason === "multi"
        ? "Lokal gesichert. Im Koop speichert der Server die Stadt selbst."
        : pushed.reason
          ? "Lokal gesichert. Auf dem Server liegt ein neuerer oder fremder Stand dieser Stadt; er wurde nicht überschrieben."
          : "Lokal gesichert. Der Koop-Server hat die Stadt nicht übernommen.");
      await this.refreshLobby();
      return;
    }
    this.hud.setSaveNote(`„${display}“ ist gespeichert (${code}), inklusive Straßen, Leitungen, Zonen, Gebäuden, Bildung und Kasse. Im Koop öffnen lädt genau diese Stadt.`);
    await this.refreshLobby();
  }

  private hasTierpark(): boolean {
    if (this.city.progress?.off) return false;
    for (let i = 0; i < this.city.services.length; i += 1) {
      if (this.city.services[i] === ServiceKind.Tierpark) return true;
    }
    return false;
  }

  /** 0.200: Reliably close every panel/modal and clear stale body backdrop flags before entering a 3D mode. */
  private closeAllPanels(): void {
    this.life?.toggle(false);
    this.orders?.toggle(false);
    this.setRosterOpen(false);
    this.setChatOpen(false);
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.focus = null;
    const ds = document.body.dataset;
    ds.inspect = "off";
    ds.life = "off";
    ds.orders = "off";
    ds.roster = "off";
    ds.chat = "off";
    if (ds.demand === "open" || ds.demand === "on") ds.demand = "closed";
  }

  private startPlaneFlight(kind: PlaneKind, airportCell: number): void {
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.closeAllPanels();
    this.plane.group.parent?.remove(this.plane.group);
    this.view.attach(this.plane.group);
    this.plane.startFromAirport(this.city, airportCell, kind, this.hasTierpark());
  }

  /** Local snow at this cell, in cm, same value the terrain and piste draw. */
  private localSnowCmAtCell(index: number): number {
    const c = cellCoords(this.city, index);
    const w = cellToWorld(this.city, c.x, c.y);
    return localSnowDepthMeters(this.city, w.x, w.z) * 100;
  }

  private snowSeasonStatus(snowCm: number): string {
    const season = snowSeasonOf(this.city);
    const name = season === "summer" ? "Sommer" : season === "winter" ? "Winter" : season === "spring" ? "Frühling" : "Herbst";
    if (snowCm >= 35) return name + " · Piste befahrbar";
    if (season === "summer") return name + " · Schnee geschmolzen";
    return name + " · Kunstschnee empfohlen";
  }

  private showCell(cell: { x: number; y: number }): void {
    let index = cellIndex(this.city, cell.x, cell.y);
    const liftBelow = liftOfSummit(this.city, index);
    const midBelow = liftBelow >= 0 ? liftBelow : liftOfMidStation(this.city, index);
    if (midBelow >= 0) index = midBelow;
    // Any cell of the 3×2 Airport opens its Airport inspector (trade & flight).
    const airAnchor = airportAnchorOf(this.city, index);
    if (airAnchor >= 0) index = airAnchor;
    const skateAnchor = skateparkAnchorOf(this.city, index);
    if (skateAnchor >= 0) index = skateAnchor;
    const worldAnchor = seaworldAnchorOf(this.city, index);
    if (worldAnchor >= 0) index = worldAnchor;
    // Any cell of the 3×3 Erlebnispark opens its gate panel.
    const lotAnchor = tierparkAnchorOf(this.city, index);
    if (lotAnchor >= 0 && !this.city.progress?.off) index = lotAnchor;
    if (this.city.services[index] === ServiceKind.Tierpark && !this.city.progress?.off) {
      this.focus = null;
      this.selected = index;
      this.hud.hideInspect();
      this.parkView.showGate(this.city, index);
      return;
    }
    this.parkView.hideGate();
    this.zooView.hide();
    if (this.selected !== index) this.hud.inspectFromTop();
    this.selected = index;
    this.view.setSnowCannonRadius(this.city.services[index] === ServiceKind.SnowCannon ? this.city : null, this.city.services[index] === ServiceKind.SnowCannon ? index : null);
    this.focus = "cell";
    this.selectedTruckId = null;
    this.followTruckId = null;
    this.view.setSelectedTruck(null);
    const families = houseReport(this.city, index);
    const service = serviceInfo(this.city.services[index]);
    const powered = (this.city.utility[index] & POWER_BIT) !== 0;
    const watered = (this.city.utility[index] & WATER_BIT) !== 0;
    const workplace = isWorkplace(this.city, index);
    const farm = workplace && this.city.zones[index] === Zone.Farm;
    const mine = workplace && this.city.zones[index] === Zone.Mine;
    const lumber = workplace && this.city.zones[index] === Zone.Lumber;
    const industrialSupply = workplace && this.city.zones[index] === Zone.Industrial && hasSawmillNear(this.city, index);
    const hub = isHub(this.city, index);
    const happy = families.length > 0 ? houseHappiness(this.city, index) : null;
    const occupied = this.city.levels[index] > 0 || this.city.services[index] !== ServiceKind.None;
    const gifted = (this.city.skills[index] & 4) !== 0;
    const unemployedHere = families.some((family) => family.members.some((member) => member.unemployed));
    const staff = workplace ? employeesAt(this.city, index) : [];
    const openings = workplace ? jobOpenings(this.city, index) : 0;
    const jobless = workplace && openings > 0 ? unemployedAdults(this.city) : [];
    const seeking = jobless.slice(0, 8);
    const school = families.length > 0 && serviceNearby(this.city, index, ServiceKind.School);
    const university = families.length > 0 && serviceNearby(this.city, index, ServiceKind.University);
    const meals = foodRatio(this.city);
    const harvest = farm ? farmYield(this.city, index, staff.length) : 0;
    const farmInfo = farm ? farmStatus(this.city, index) : null;
    const dug = mine ? mineOreYield(this.city, index, staff.length) : 0;
    const mineInfo = mine ? mineStatus(this.city, index) : null;
    const felled = lumber ? lumberWoodYield(this.city, index, staff.length) : 0;
    const lumberInfo = lumber ? lumberStatus(this.city, index) : null;
    this.setRosterOpen(false);
    this.setChatOpen(false);
    this.shrinkCompactHud("inspect");
    if (!occupied && this.city.zones[index] === Zone.None && this.city.roads[index] === 0 && !isWater(this.city, index)) {
      const clickW = cellToWorld(this.city, cell.x, cell.y);
      let bestRun: { liftCell: number; runIndex: number; route: ReturnType<typeof computeSkiRunRoute>; d: number } | null = null;
      for (const lc of cellsWith(this.city.services, ServiceKind.SkiLift)) {
        const allRuns = liftRuns(this.city, lc);
        for (let ri = 0; ri < allRuns.length; ri += 1) {
          const rt = allRuns[ri]!;
          const hit = pisteNear(rt, clickW.x, clickW.z);
          if (hit.dist <= RUN_HALF + 3.5 && (!bestRun || hit.dist < bestRun.d)) {
            bestRun = { liftCell: lc, runIndex: ri, route: rt, d: hit.dist };
          }
        }
      }
      if (bestRun) {
        const facts = runFacts(this.city, bestRun.route);
        const diff = pisteDifficulty(facts.mean, facts.steepest);
        const pName = pisteName(this.city, bestRun.liftCell, bestRun.runIndex);
        const lName = this.city.progress?.skiLifts?.[bestRun.liftCell]?.name || liftModelOf(this.city, bestRun.liftCell).name;
        const drop = Math.max(0, Math.round(bestRun.route.summit.y - bestRun.route.valley.y));
        const rankEntry = skiLiftRanking(this.city).find((r) => r.cell === bestRun!.liftCell);
        const popNote = rankEntry?.isMostPopular ? " · Beliebtester Lift" : "";
        this.hud.showInspect({
          kind: "field",
          kicker: "Skipiste",
          title: pName,
          stats: [
            { icon: "people", label: "Schwierigkeit", value: diff.label },
            { icon: "work", label: "Länge", value: Math.round(facts.length) + " m" },
            { icon: "home", label: "Höhenmeter", value: drop + " hm" },
            { icon: "work", label: "Lift", value: lName + popNote, tone: rankEntry?.isMostPopular ? "good" : undefined },
            { icon: "home", label: "Schneehöhe", value: formatSnowDepth(this.localSnowCmAtCell(index) / 100), tone: this.localSnowCmAtCell(index) >= 35 ? "good" : "bad" },
            { icon: "work", label: "Saison-Status", value: this.snowSeasonStatus(this.localSnowCmAtCell(index)), tone: this.localSnowCmAtCell(index) >= 35 ? "good" : "bad" },
          ],
          families: [],
          hires: [],
          pisteInfo: { liftCell: bestRun.liftCell, runIndex: bestRun.runIndex, pisteName: pName, liftName: lName },
          note: diff.short + " (" + Math.round(facts.length) + " m, " + drop + " hm) am Lift " + lName + ".",
          budget: null,
          gift: null,
          canRotate: false,
        });
        return;
      }
    }
    if (this.city.services[index] === ServiceKind.TackleShop) {
      const fState = this.city.progress?.fishing;
      const owned = ownedBaitIds(fState, (id) => wallet.owns(id));
      const speciesCount = Object.keys(fState?.records ?? {}).length;
      const totalCatches = fState?.total ?? 0;
      this.hud.showInspect({
        kind: "field",
        kicker: "Freizeit & Angeln",
        title: "Angelladen",
        stats: [
          { icon: "work", label: "Köder im Besitz", value: `${owned.length} / ${FISHING_BAITS.length}`, tone: owned.length > 1 ? "good" : undefined },
          { icon: "people", label: "Fischarten", value: `${speciesCount} / ${FISH_SPECIES.length}`, tone: speciesCount > 0 ? "good" : undefined },
          { icon: "home", label: "Gefangene Fische", value: String(totalCatches) },
        ],
        families: [],
        hires: [],
        tackleShop: { baits: owned.length, maxBaits: FISHING_BAITS.length, species: speciesCount, maxSpecies: FISH_SPECIES.length },
        note: "Kaufe bessere Köder für Taler und sieh dir deine Fangliste mit Rekorden an. Zum Angeln einfach lange aufs Wasser, den Strand oder den Pier drücken!",
        budget: null,
        gift: null,
        canRotate: true,
      });
      return;
    }
    if (isSkiEntryService(this.city.services[index] ?? 0)) {
      const sk = this.city.services[index]!;
      const snowCm = Math.round(this.localSnowCmAtCell(index));
      const title = sk === ServiceKind.SkiLift ? this.city.progress?.skiLifts?.[index]?.name ?? "Liftanlage" : sk === ServiceKind.SkiLodge ? "Berghütte mit Skibar" : "Equipment-Verleih";
      this.hud.showInspect({
        kind: "field",
        kicker: "Skigebiet & Wintertourismus",
        title,
        stats: (() => {
          const baseStats: Array<{ icon: "home" | "work" | "people"; label: string; value: string; tone?: "good" | "bad" }> = [
            { icon: "home", label: "Schneehöhe", value: String(snowCm) + " cm", tone: snowCm >= 50 ? "good" : "bad" },
            { icon: "work", label: "Saison-Status", value: this.snowSeasonStatus(snowCm), tone: snowCm >= 35 ? "good" : "bad" },
          ];
          if (sk === ServiceKind.SkiLift) {
            const inc = skiLiftIncome(this.city, index);
            const rankEntry = skiLiftRanking(this.city).find((r) => r.cell === index);
            baseStats.push({ icon: "work", label: "Einnahmen", value: "+" + inc + " €/Monat", tone: inc > 0 ? "good" : undefined });
            if (rankEntry) {
              baseStats.push({
                icon: "people",
                label: "Beliebtheit",
                value: rankEntry.isMostPopular ? "★ Beliebtester Lift" : "Platz #" + rankEntry.rank + " von " + rankEntry.total,
                tone: rankEntry.isMostPopular ? "good" : undefined,
              });
            }
            const joint = liftJoint(this.city, index);
            if (joint) baseStats.push({ icon: "work", label: "Zweigt ab von", value: liftLabel(this.city, joint.mid.lift) });
            const away = liftBranches(this.city, index).length;
            if (away > 0) baseStats.push({ icon: "work", label: "Abzweige", value: away === 1 ? "1 Lift" : away + " Lifte" });
          }
          return baseStats;
        })(),
        families: [],
        hires: [],
        skiResort: { cell: index, runs: sk === ServiceKind.SkiLift ? liftRuns(this.city, index).length : 0, snowDepthCm: snowCm, system: this.snowSystem(), ...(sk === ServiceKind.SkiLift ? { queue: (() => { const q = liftQueueInfo(this.city, index); const m = liftModelOf(this.city, index); return { model: m.id, name: m.name, waiting: q.waiting, wait: liftWaitText(q), closed: q.closed, restaurant: m.id === LIFT_TRAM }; })(), style: liftStyleView(this.city, index), light: { cell: index, level: liftLight(this.city, index), cost: liftLightCost(this.city, index, liftLight(this.city, index) + 1), funds: this.city.funds } } : {}), ...(sk === ServiceKind.SkiLodge ? { bar: { treat: this.skiTreat } } : {}), ...(sk === ServiceKind.SkiRental ? { rental: true } : {}) },
        note: service?.blurb ?? null,
        budget: null,
        gift: null,
        canRotate: canRotateCityCell(this.city, index),
      });
      return;
    }
    if (this.city.services[index] === ServiceKind.Seaworld) {
      this.showSeaworld();
      return;
    }
    if (this.city.services[index] === ServiceKind.Skatepark) {
      this.showSkatepark(index);
      return;
    }
    if (isFunparkService(this.city.services[index] ?? 0)) {
      this.showFunpark(index, this.city.services[index] as ServiceId);
      return;
    }
    if (this.city.services[index] === ServiceKind.SnowCannon) {
      const mode = snowCannonMode(this.city, index);
      const active = isSnowCannonActive(this.city, index);
      const cc = cellCoords(this.city, index);
      const cw = cellToWorld(this.city, cc.x, cc.y);
      const localSnowM = localSnowDepthMeters(this.city, cw.x, cw.z);
      const snowCm = Math.round(localSnowM * 100);
      this.hud.showInspect({
        kind: "field",
        kicker: "Skigebiet · Schneeanlage",
        title: "Schneekanone",
        stats: [
          { icon: "bolt", label: "Strom", value: powered ? "Netz" : "Berg-Aggregat", tone: "good" },
          { icon: "drop", label: "Wasser", value: watered ? "Netz" : "Berg-Tank", tone: "good" },
          { icon: "home", label: "Modus", value: snowCannonModeLabel(mode).replace(" (bei Schneemangel)", ""), tone: active ? "good" : undefined },
          { icon: "work", label: "Schnee hier", value: formatSnowDepth(localSnowM), tone: localSnowM >= 0.35 ? "good" : "bad" },
        ],
        families: [],
        hires: [],
        snowCannon: { cell: index, mode, active, snowDepthCm: snowCm, system: this.snowSystem() },
        note: service?.blurb ?? null,
        budget: null,
        gift: null,
        canRotate: canRotateCityCell(this.city, index),
      });
      return;
    }
    if (this.city.services[index] === ServiceKind.Supermarket || this.city.services[index] === ServiceKind.GasStation) {
      const isMarket = this.city.services[index] === ServiceKind.Supermarket;
      const tier = retailPriceTier(this.city, index);
      const spec = PRICE_TIERS[tier];
      const served = retailServedHouseholds(this.city, index);
      const earn = retailBuildingIncome(this.city, index);
      this.hud.showInspect({
        kind: "field",
        kicker: isMarket ? "Nahversorgung" : "Kraftstoff",
        title: isMarket ? "Supermarkt" : "Tankstelle",
        stats: [
          { icon: "bolt", label: "Strom", value: powered ? "an" : "fehlt", tone: powered ? "good" : "bad" },
          { icon: "drop", label: "Wasser", value: watered ? "an" : "fehlt", tone: watered ? "good" : "bad" },
          { icon: "home", label: "Haushalte im Radius", value: String(served), tone: served > 0 ? "good" : undefined },
          { icon: "work", label: "Einnahmen", value: `+${earn} € / Zyklus`, tone: "good" },
          {
            icon: isMarket ? "food" : "car",
            label: isMarket ? "Lebensmittelpreis" : "Spritpreis",
            value: `${spec.label} (${isMarket ? spec.foodPriceText : spec.fuelPriceText})`,
            tone: tier === "expensive" ? "bad" : tier === "cheap" ? "good" : undefined,
          },
        ],
        families: [],
        hires: [],
        retailPrice: { kind: isMarket ? "supermarket" : "gasstation", tier },
        note: service?.blurb ?? null,
        budget: null,
        gift: null,
        canRotate: canRotateCityCell(this.city, index),
      });
      return;
    }
    if (this.city.services[index] === ServiceKind.CityHall) {
      const pol = cityPoliticsSummary(this.city);
      this.hud.showInspect({
        kind: "field",
        kicker: "Wahrzeichen · Stadtverwaltung",
        title: "Rathaus",
        stats: [
          { icon: "bolt", label: "Strom", value: powered ? "an" : "fehlt", tone: powered ? "good" : "bad" },
          { icon: "drop", label: "Wasser", value: watered ? "an" : "fehlt", tone: watered ? "good" : "bad" },
          { icon: "people", label: "Einwohner", value: computeStats(this.city).population.toLocaleString("de-DE") },
          { icon: "people", label: "Im Bürgerregister", value: `${pol.totalResidents} aus ${pol.totalFamilies} Familien` },
          {
            icon: "work",
            label: "Forderungen",
            value: pol.demands.length > 0 ? `${pol.demands.length} offen` : "Keine",
            tone: pol.demands.length > 0 ? "bad" : "good",
          },
        ],
        families: [],
        hires: [],
        cityPolitics: {
          totalResidents: pol.totalResidents,
          percents: pol.percents,
          demands: pol.demands,
        },
        note: service?.blurb ?? null,
        budget: cellBudget(this.city, index),
        gift: null,
        canRotate: canRotateCityCell(this.city, index),
      });
      return;
    }
    if (this.city.services[index] === ServiceKind.Logistics) {
      const st = depotStatus(this.city, index);
      this.setRosterOpen(false);
      this.setChatOpen(false);
      this.shrinkCompactHud("inspect");
      this.hud.showInspect({
        kind: "logistics",
        kicker: "Logistik",
        title: "Spedition",
        stats: [
          { icon: "people", label: "Fahrer", value: `${st.drivers} / ${st.maxDrivers}`, tone: st.drivers > 0 ? "good" : "bad" },
          { icon: "truck", label: "Aktive LKWs", value: String(st.activeTrucks), tone: st.activeTrucks > 0 ? "good" : undefined },
          { icon: "box", label: "Lieferungen", value: `${st.deliveries.toLocaleString("de-DE")} · +${st.earned.toLocaleString("de-DE")} €`, tone: st.deliveries > 0 ? "good" : undefined },
          { icon: "bolt", label: "Unterhalt", value: `${st.upkeep} € / Zyklus` },
        ],
        families: [],
        hires: [],
        logistics: {
          depotCell: index,
          drivers: st.drivers,
          maxDrivers: st.maxDrivers,
          hireCost: DRIVER_HIRE_COST,
          canHire: st.drivers < st.maxDrivers && this.city.funds >= DRIVER_HIRE_COST,
          canFire: st.drivers > 0,
          hint: st.hint,
          trucks: st.trucks.map((tr) => ({
            id: tr.id,
            plate: tr.plate,
            driverName: tr.driverName,
            cargo: tr.cargo,
            orderTitle: tr.orderTitle,
            route: `${tr.fromLabel} → ${tr.toLabel}`,
            cargoText: tr.amount > 0 ? `${tr.amount} ${CARGO_INFO[tr.cargo].unit}` : "Anfahrt",
          })),
        },
        note: null,
        budget: cellBudget(this.city, index),
        gift: null,
        canRotate: canRotateCityCell(this.city, index),
      });
      return;
    }
    if (this.city.services[index] === ServiceKind.Construction) {
      const rep = constructionCompanyReport(this.city, index);
      if (rep) {
        const hint =
          rep.workers === 0
            ? "Stelle mindestens einen Bauarbeiter ein, um in Wohnhäusern sichtbare Upgrades (Pool, Solar, Pavillon, Garage, Gewächshaus) zu bauen."
            : rep.busyWorkers > 0
              ? `${rep.busyWorkers} von ${rep.workers} Bauarbeitern sind gerade auf Baustellen aktiv.`
              : `Alle ${rep.workers} Bauarbeiter sind bereit. Tippe ein Wohnhaus an und starte dort ein Upgrade.`;
        this.hud.showInspect({
          kind: "construction",
          kicker: "Bauhof",
          title: "Baufirma",
          stats: [
            { icon: "people", label: "Bauarbeiter", value: `${rep.workers} / ${rep.maxWorkers}`, tone: rep.workers > 0 ? "good" : "bad" },
            { icon: "work", label: "Frei / Aktiv", value: `${rep.freeWorkers} frei · ${rep.busyWorkers} aktiv`, tone: rep.freeWorkers > 0 ? "good" : undefined },
            { icon: "box", label: "Fertiggestellt", value: String(rep.completed), tone: rep.completed > 0 ? "good" : undefined },
            { icon: "bolt", label: "Lohnkosten", value: `${rep.upkeep} € / Zyklus` },
          ],
          families: [],
          hires: [],
          construction: {
            companyCell: index,
            workers: rep.workers,
            maxWorkers: rep.maxWorkers,
            busyWorkers: rep.busyWorkers,
            freeWorkers: rep.freeWorkers,
            hireCost: rep.hireCost,
            canHire: rep.canHire,
            canFire: rep.canFire,
            hint,
            jobs: rep.jobs.map((j) => {
              const hc = cellCoords(this.city, j.houseCell);
              return {
                id: j.id,
                houseCell: j.houseCell,
                houseLabel: `Haus ${hc.x},${hc.y}`,
                upgrade: j.upgrade,
                upgradeName: HOUSE_UPGRADES[j.upgrade].name,
                workerName: j.workerName,
                percent: Math.min(99, Math.round((j.progress / Math.max(1, j.totalTicks)) * 100)),
              };
            }),
          },
          note: null,
          budget: cellBudget(this.city, index),
          gift: null,
          canRotate: canRotateCityCell(this.city, index),
        });
        return;
      }
    }
    const supplyInfo = supplyStatusForBuilding(this.city, index);
    if (hub) {
      const kind = this.city.services[index] === ServiceKind.Harbor ? "harbor" : "airport";
      const partner = logisticsPartner(this.city, index);
      const partnerSpot = partner !== null ? cellCoords(this.city, partner) : null;
      const staffed = employeesAt(this.city, index);
      const openingsHere = jobOpenings(this.city, index);
      const joblessHub = openingsHere > 0 ? unemployedAdults(this.city) : [];
      const seekingHub = joblessHub.slice(0, 8);
      const fish = kind === "harbor" ? harborYield(this.city, index, staffed.length) : 0;
      const heat = this.city.tradeHeat ?? 0;
      const earn = hubIncome(this.city, index);
      const slots = hubSlots(this.city, index);
      const used = pendingAt(this.city, index);
      this.hud.showInspect({
        kind,
        kicker: kind === "harbor" ? "Seeverkehr" : "Luftverkehr",
        title: kind === "harbor" ? "Hafen" : "Flughafen",
        stats: [
          { icon: "bolt", label: "Strom", value: powered ? "an" : "fehlt", tone: powered ? "good" : "bad" },
          { icon: "drop", label: "Wasser", value: watered ? "an" : "fehlt", tone: watered ? "good" : "bad" },
          { icon: kind === "harbor" ? "boat" : "plane", label: "Ertrag", value: `+${earn} € / 2 s`, tone: "good" },
          ...(partner !== null ? [{ icon: "truck" as const, label: "Logistik", value: "Hafen ↔ Flughafen (+85 €)", tone: "good" as const }] : []),
          ...(hasActiveTierpark(this.city) ? [{ icon: "people" as const, label: "Park-Bonus", value: "+45 € / 2 s (Tourismus)", tone: "good" as const }] : []),
          { icon: "work", label: "Handel", value: `${used}/${slots} Plätze` },
          { icon: "food", label: "Stadtnahrung", value: String(this.city.food) },
          { icon: "people", label: "Markt", value: heat <= 12 ? "frei" : `satt ${heat}%`, tone: heat >= 70 ? "bad" : "good" },
          ...(kind === "harbor" ? [{ icon: "food" as const, label: "Fischerei", value: staffed.length === 0 ? "ohne Arbeiter 0" : `+${fish}`, tone: fish > 0 ? "good" as const : "bad" as const }] : []),
          { icon: "work", label: "Jobs", value: `${staffed.length} belegt · ${openingsHere} frei` },
        ],
        families: [],
        hireAll: Math.min(openingsHere, joblessHub.length),
        hires: seekingHub.map((adult) => ({
          name: adult.name,
          detail: `${adult.educationLabel}`,
          home: adult.home,
          slot: adult.slot,
        })),
        trade: [...(kind === "harbor" ? [this.boatDeal(index)] : []), ...TRADE.map((deal) => {
          const quote = quoteTrade(this.city, index, deal);
          const enabled = this.canTrade(deal.id);
          return {
            id: deal.id,
            name: deal.name,
            side: deal.side,
            detail: quote?.detail ?? tradeEffect(deal),
            price: `${(quote?.price ?? deal.price).toLocaleString("de-DE")} €`,
            enabled,
            hint: enabled ? null : this.tradeBlockReason(deal.id),
          };
        })],
        note: [
          kind === "harbor"
            ? "Hafen: mehr Menge, niedrigere Preise, längere Lieferzeit. Schiffe fahren raus aufs Meer."
            : "Flughafen: schnell, teurer, weniger Kapazität. Flugzeuge starten und landen.",
          partnerSpot
            ? `Logistik-Verbund mit ${kind === "harbor" ? "Flughafen" : "Hafen"} ${partnerSpot.x},${partnerSpot.y}: günstigere Umschläge, Touristen, extra Handelsplatz.`
            : "Mit Hafen und Flughafen in der Nähe (Straße oder 14 Felder) entsteht ein Logistik-Verbund.",
          heat > 20 ? `Exportpreise bei Marktsättigung ${Math.round(marketMultiplier(heat) * 100)} %. Erholt sich mit der Zeit.` : null,
          powered && watered ? null : "Ohne Strom oder Wasser bleibt das Gebäude dunkel — Handel geht trotzdem, Fischerei und Jobs schwächeln.",
        ].filter(Boolean).join(" "),
        airportFlight: kind === "airport" ? { cell: index, hasPark: this.hasTierpark() } : null,
        harborSea: kind === "harbor"
          ? (() => {
              const boatsHere = this.city.progress?.sea?.boats.filter((b) => b.home === index) ?? [];
              return { cell: index, boats: boatsHere.length, firstBoatId: boatsHere[0]?.id ?? -1 };
            })()
          : null,
        supplyLine: supplyInfo ? { text: supplyInfo.line, boosted: supplyInfo.activeBoost } : null,
        budget: cellBudget(this.city, index),
        gift: null,
      });
      return;
    }
    this.hud.showInspect({
      kind: isPlant(service?.kind) || service?.kind === ServiceKind.Battery ? "power" : service?.kind === ServiceKind.Water ? "water" : farm ? "farm" : mine ? "mine" : lumber ? "lumber" : workplace ? "work" : families.length > 0 ? "home" : "field",
      kicker: farm ? "Landwirtschaft" : mine ? "Bergbau" : lumber ? "Holzwirtschaft" : service ? "Gebäude" : workplace ? (this.city.zones[index] === Zone.Industrial ? "Industrie" : "Gewerbe") : families.length > 0 ? "Wohnhaus" : "Feld",
      title: (this.homeAt(index) ? homeTitle(this.homeAt(index)!, this.profileId) : undefined) ?? service?.name ?? (farm ? (farmInfo?.livestock ? "Bauernhof mit Tieren" : "Bauernhof · Getreide") : mine ? (mineInfo?.modeLabel ?? "Bergwerk") : lumber ? (lumberInfo?.modeLabel ?? "Holzfällerhütte") : families.length > 0 || workplace ? `Stufe ${this.city.levels[index]}` : `${cell.x}, ${cell.y}`),
      stats: isPlant(service?.kind) || service?.kind === ServiceKind.Battery ? this.powerStats(index) : [
        // A home of one's own does without both
        ...(this.homeAt(index) ? [] : <InspectStat[]>[
        { icon: "bolt", label: "Strom", value: powered ? "versorgt" : "ohne", tone: powered ? "good" : "bad" },
        { icon: "drop", label: "Wasser", value: watered ? "versorgt" : "ohne", tone: watered ? "good" : "bad" },
        ]),
        ...(families.length > 0 ? [
          { icon: "people" as const, label: "Bewohner", value: `${this.city.levels[index] * 12} · ${families.length} ${families.length === 1 ? "Haushalt" : "Haushalte"}` },
          { icon: "car" as const, label: "Autos", value: String(families.reduce((sum, family) => sum + family.cars.length, 0)) },
          { icon: "food" as const, label: "Nahrung", value: meals >= 1 ? "satt" : "knapp", tone: meals >= 1 ? "good" as const : "bad" as const },
          { icon: "people" as const, label: "Glück", value: happy?.label ?? "—", tone: happy && happy.score >= 0.7 ? "good" as const : happy?.beach ? "good" as const : undefined },
          { icon: "book" as const, label: "Schule", value: school ? "im Viertel" : "fehlt", tone: school ? "good" as const : "bad" as const },
          { icon: "book" as const, label: "Universität", value: university ? "im Viertel" : "fehlt", tone: university ? "good" as const : "bad" as const },
        ] : []),
        ...(workplace ? [
          { icon: "work" as const, label: "Frei", value: String(openings) },
          { icon: "people" as const, label: "Belegt", value: String(staff.length) },
          { icon: "bolt" as const, label: "Ertrag", value: (this.city.utility[index] & (POWER_BIT | WATER_BIT)) === (POWER_BIT | WATER_BIT) ? "voll versorgt" : "ohne Strom/Wasser kaum Ertrag" },
        ] : []),
        ...(farm && farmInfo ? [
          { icon: "food" as const, label: "Anbau", value: farmInfo.cropLabel, tone: "good" as const },
          { icon: "food" as const, label: "Nahrung", value: staff.length === 0 ? "ohne Arbeiter 0" : `${harvest} von ${staff.length} Arbeitern`, tone: harvest > 0 ? "good" as const : "bad" as const },
          { icon: "drop" as const, label: "Bewässerung", value: farmInfo.irrigation ? "angelegt" : "fehlt", tone: farmInfo.irrigation ? "good" as const : "bad" as const },
          { icon: "home" as const, label: "Silo", value: farmInfo.silo ? "steht" : "fehlt", tone: farmInfo.silo ? "good" as const : "bad" as const },
        ] : []),
        ...(mine && mineInfo ? (() => {
          const veins = mineDiscoveredVeinTotal(this.city, index);
          const smeltRate = mineAutoSmeltRate(this.city, index, staff.length);
          return [
            { icon: "work" as const, label: "Abbau", value: veins === 0 ? "Stollen aufsprengen" : staff.length === 0 ? "ohne Arbeiter 0" : `+${dug} Erz / Zyklus`, tone: dug > 0 ? "good" as const : "bad" as const },
            { icon: "work" as const, label: "Adern", value: `${veins} entdeckt`, tone: veins > 0 ? "good" as const : "bad" as const },
            { icon: "work" as const, label: "Erz / Stahl", value: `${this.city.ore ?? 0} Erz · ${this.city.steel ?? 0} Stahl`, tone: (this.city.steel ?? 0) > 0 ? "good" as const : "bad" as const },
            { icon: "bolt" as const, label: "Ofen", value: mineInfo.furnace ? `${mineInfo.foundry ? "Gießerei" : "Schmelzofen"} (+${smeltRate} Stahl)` : "fehlt", tone: mineInfo.furnace ? "good" as const : "bad" as const },
          ];
        })() : []),
        ...(lumber && lumberInfo ? [
          { icon: "work" as const, label: "Holzertrag", value: `+${felled} Holz / Zyklus`, tone: "good" as const },
          { icon: "work" as const, label: "Wald-Umfeld", value: `${lumberInfo.forestCount} Bäume (×${lumberInfo.forestMult.toFixed(1)})`, tone: lumberInfo.forestCount > 0 ? "good" as const : undefined },
          { icon: "work" as const, label: "Holz-Lager", value: String(this.city.wood ?? 0), tone: (this.city.wood ?? 0) > 6 ? "good" as const : "bad" as const },
          { icon: "bolt" as const, label: "Sägewerk", value: lumberInfo.sawmill ? (lumberInfo.timberyard ? "Sägewerk & Handel" : "aktiv") : "noch nicht ausgebaut", tone: lumberInfo.sawmill ? "good" as const : undefined },
        ] : []),
        ...(industrialSupply ? [
          { icon: "work" as const, label: "Sägewerk", value: "+15 % Zuliefer-Bonus", tone: "good" as const },
        ] : []),
        ...(isSupplyBoosted(this.city, index) ? [
          { icon: "truck" as const, label: "Spedition", value: "+20 % Lieferbonus", tone: "good" as const },
        ] : []),
      ],
      connect: this.connectOffer(index),
      dwelling: this.dwellingOf(index),
      families: families.map((family) => ({
        surname: family.surname,
        cars: family.cars.map((car) => car.label),
        members: family.members.map((member) => ({
          name: member.name,
          child: member.child,
          education: member.educationLabel,
          job: member.child ? "kein Beruf" : member.job,
          unemployed: member.unemployed,
          activity: residentActivityAt(this.city, index, member.slot, member.child).label,
        })),
      })),
      hireAll: Math.min(openings, jobless.length),
      hires: seeking.map((adult) => ({
        name: adult.name,
        detail: `${adult.educationLabel}`,
        home: adult.home,
        slot: adult.slot,
      })),
      ...(() => {
        if (!isTourism(this.city, index)) return { tracks: undefined, tracksSummary: null };
        const part = partitionTourismStaff(staff, tourismOf(this.city).trainees, this.city.tick);
        return {
          tracks: part.pending.map(({ staff: adult, trainee: row }) => ({
            name: adult.name,
            detail: row ? traineeLabel(row, this.city.tick) : "Noch keine Ausbildung gewählt",
            home: adult.home,
            slot: adult.slot,
            role: row?.role,
          })),
          tracksSummary: part.trainedSummary,
        };
      })(),
      trade: isPlant(service?.kind) || service?.kind === ServiceKind.Battery ? this.powerDeals() : farm
        ? (["livestock", "wheat", "irrigation", "silo"] as const).map((action) => {
          const upgrade = FARM_UPGRADES[action];
          const available = farmActionAvailable(this.city, index, action);
          const canPay = this.city.funds >= upgrade.cost;
          const enabled = available.ok && canPay;
          return {
            id: `farm:${action}`,
            name: upgrade.name,
            side: upgrade.side,
            detail: upgrade.detail,
            price: `${upgrade.cost.toLocaleString("de-DE")} €`,
            enabled,
            hint: !available.ok ? available.hint : !canPay ? "Zu wenig Geld in der Kasse." : null,
          };
        })
        : mine
        ? ([
          ...(["shaft", "furnace", "foundry"] as const).map((action) => {
            const upgrade = MINE_UPGRADES[action];
            const available = mineActionAvailable(this.city, index, action);
            const canPay = this.city.funds >= upgrade.cost;
            const enabled = available.ok && canPay;
            return {
              id: `mine:${action}`,
              name: upgrade.name,
              side: upgrade.side,
              detail: upgrade.detail,
              price: `${upgrade.cost.toLocaleString("de-DE")} €`,
              enabled,
              hint: !available.ok ? available.hint : !canPay ? "Zu wenig Geld in der Kasse." : null,
            };
          }),
          (() => {
            const available = mineActionAvailable(this.city, index, "smelt");
            const canPay = this.city.funds >= SMELT_COST;
            const enabled = available.ok && canPay;
            return {
              id: "mine:smelt",
              name: "Erz einschmelzen",
              side: "export" as const,
              detail: "Charge Erz → Stahl für Schienen und Stationen",
              price: `${SMELT_COST.toLocaleString("de-DE")} €`,
              enabled,
              hint: !available.ok ? available.hint : !canPay ? "Zu wenig Geld in der Kasse." : null,
            };
          })(),
        ])
        : lumber
        ? ([
          ...(["sawmill", "nursery", "timberyard"] as const).map((action) => {
            const upgrade = LUMBER_UPGRADES[action];
            const available = lumberActionAvailable(this.city, index, action);
            const canPay = this.city.funds >= upgrade.cost;
            const enabled = available.ok && canPay;
            return {
              id: `lumber:${action}`,
              name: upgrade.name,
              side: upgrade.side,
              detail: upgrade.detail,
              price: `${upgrade.cost.toLocaleString("de-DE")} €`,
              enabled,
              hint: !available.ok ? available.hint : !canPay ? "Zu wenig Geld in der Kasse." : null,
            };
          }),
          (() => {
            const available = lumberActionAvailable(this.city, index, "sell");
            const payout = lumberInfo?.timberyard ? Math.round(LUMBER_SELL_PAYOUT * 1.35) : LUMBER_SELL_PAYOUT;
            return {
              id: "lumber:sell",
              name: "Bauholz verkaufen",
              side: "export" as const,
              detail: `${LUMBER_SELL_WOOD} Holz zu veredeltem Bauholz verkaufen`,
              price: `+${payout.toLocaleString("de-DE")} €`,
              enabled: available.ok,
              hint: !available.ok ? available.hint : null,
            };
          })(),
        ])
        : [],
      note: farm
        ? [
          farmInfo ? `${farmInfo.modeLabel}: ${farmInfo.cropLabel}.` : "",
          staff.length > 0 ? `Arbeiter: ${staff.map((adult) => adult.name).join(", ")}. Nahrung ${harvest}.` : "Ohne Arbeiter wächst hier fast nichts.",
          "Standard ist Getreide. Tiere bringen mehr Nahrung, sind von außen als Weide zu sehen.",
          seeking.length > 0 ? "Arbeitslose anstellen." : "",
        ].filter(Boolean).join(" ")
        : mine
        ? [
          mineInfo?.modeLabel ?? "Bergwerk",
          staff.length > 0 ? `Bergleute: ${staff.map((adult) => adult.name).join(", ")}. Erz +${dug}.` : "Ohne Arbeiter kommt kein Erz.",
          "Schmelzofen und Gießerei machen aus Erz Stahl — den brauchen Achterbahn-Schienen.",
          seeking.length > 0 ? "Arbeitslose anstellen." : "",
        ].filter(Boolean).join(" ")
        : lumber
        ? [
          lumberInfo?.modeLabel ?? "Holzfällerhütte",
          staff.length > 0 ? `Holzfäller: ${staff.map((adult) => adult.name).join(", ")}. +${felled} Holz.` : `Grundbetrieb +${felled} Holz. Arbeiter anstellen steigert den Ertrag deutlich.`,
          "Mit Sägewerk wird Bauholz verarbeitet und umliegende Fabriken erhalten +15 % Ertrag.",
          seeking.length > 0 ? "Arbeitslose anstellen." : "",
        ].filter(Boolean).join(" ")
        : this.city.services[index] === ServiceKind.Parking
        ? (() => {
          const info = this.view.parkingInfo(index);
          return info ? `Belegt: ${info.used} von ${info.total} Stellplätzen. ${info.used >= info.total ? "Voll – ein weiterer Parkplatz in der Nähe hilft." : "Es gibt noch freie Plätze."}` : (service?.blurb ?? null);
        })()
        : this.homeAt(index) ? HOME_KINDS[this.homeAt(index)!.kind]!.blurb
        : service?.blurb
        ?? (workplace ? [staff.length > 0 ? `Beschäftigt: ${staff.map((adult) => adult.name).join(", ")}` : "Noch niemand angestellt.", seeking.length > 0 ? "Arbeitslose aus der Stadt anstellen." : ""].filter(Boolean).join(" ") : null)
        ?? (happy?.beach ? "Die Bewohner gehen an den Strand — starkes Glück, grüne Smileys über den Köpfen." : null)
        ?? (unemployedHere ? "Arbeitslose stellt man im Gewerbe, in der Industrie, am Hafen, Flughafen, auf dem Bauernhof, im Bergwerk oder im Tourismuszentrum an." : null)
        ?? (families.length === 0 && !service ? (isRoad(this.city, index) ? "Straße" : "Hier ist nichts gebaut.") : null),
      houseUpgrades: this.city.zones[index] === Zone.Residential && this.city.levels[index] > 0 ? this.buildHouseUpgradesView(index) : null,
      mineEnter: mine ? { cell: index, summary: mineDiscoveredMaterials(this.city, index).length > 0 ? mineMaterialSummary(this.city, index) : "", workers: staff.length } : null,
      supplyLine: supplyInfo ? { text: supplyInfo.line, boosted: supplyInfo.activeBoost } : null,
      budget: occupied && !isDeco(this.city.services[index]) ? cellBudget(this.city, index) : null,
      gift: families.length > 0 && !gifted ? `Studium finanzieren (${scholarshipCost(this.city.levels[index])} €)` : null,
      canRotate: canRotateCityCell(this.city, index),
      ...(this.city.services[index] === ServiceKind.CityHall ? { lookText: "Flagge malen" } : {}),
      ...(canStyleRoad(this.city, index) ? { lookText: "Bäume, Laternen, Belag" } : {}),
      canLook: canStyleRoad(this.city, index) || (this.city.services[index] === ServiceKind.CityHall && this.albumCity() !== null) || canLook(this.city, index) && (!this.homeAt(index) || mayFurnish(this.homeAt(index)!, this.profileId, this.myName())),
    });
  }

  private showTruck(truck: LogisticsTruck): void {
    this.zooView.hide();
    this.parkView.hideGate();
    this.focus = "truck";
    this.selectedTruckId = truck.id;
    this.view.setSelectedTruck(truck.id);
    this.setRosterOpen(false);
    this.setChatOpen(false);
    this.shrinkCompactHud("inspect");
    const cargoMeta = CARGO_INFO[truck.cargo];
    const maxStep = Math.max(1, truck.path.length - 1);
    const progress = Math.max(0, Math.min(1, truck.step / maxStep));
    const phaseLabel =
      truck.phase === "to_pickup"
        ? "Anfahrt zur Abholung"
        : truck.phase === "to_dropoff"
          ? "Liefert Fracht aus"
          : "Rückfahrt zur Spedition";
    const loadedText =
      truck.amount > 0
        ? `${truck.amount} ${cargoMeta.unit} geladen`
        : `Leerfahrt (${truck.plannedAmount} ${cargoMeta.unit} bestellt)`;
    this.hud.showInspect({
      kind: "truck",
      kicker: `${truck.plate} · ${truck.driverName}`,
      title: truck.orderTitle,
      stats: [
        { icon: "box", label: "Fracht", value: truck.amount > 0 ? `${truck.amount} ${cargoMeta.name}` : "Leerfahrt", tone: truck.amount > 0 ? "good" : undefined },
        { icon: "truck", label: "Status", value: truck.phase === "to_dropoff" ? "Beladen" : "Unterwegs", tone: "good" },
      ],
      families: [],
      hires: [],
      truck: {
        id: truck.id,
        plate: truck.plate,
        driverName: truck.driverName,
        depotCell: truck.depotCell,
        cargo: truck.cargo,
        cargoLabel: cargoMeta.name,
        loadedText,
        orderTitle: truck.orderTitle,
        fromLabel: truck.fromLabel,
        toLabel: truck.toLabel,
        phaseLabel,
        progress,
        effectLabel: truck.effectLabel,
        following: this.followTruckId === truck.id,
      },
      note: null,
      budget: null,
      gift: null,
    });
  }

  private showTruckById(id: number, silent = false): void {
    const truck = logisticsOf(this.city).trucks.find((t) => t.id === id);
    if (!truck) {
      if (!silent) {
        playSfx("click");
        if (this.selected >= 0 && (this.city.services[this.selected] === ServiceKind.Construction || (this.city.zones[this.selected] === Zone.Residential && houseJobsAt(this.city, this.selected).length > 0))) {
      if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
    }
    if (this.selected >= 0 && this.city.services[this.selected] === ServiceKind.Logistics) {
          const c = cellCoords(this.city, this.selected);
          const w = cellToWorld(this.city, c.x, c.y);
          this.camera.focusNear(w.x, w.z, 98);
          this.flash("Dieser Fahrer ist gerade im Depot — Kamera auf Spedition.");
          return;
        }
        this.flash("Dieser LKW ist bereits wieder im Depot.");
      }
      this.focus = null;
      this.selectedTruckId = null;
      this.followTruckId = null;
      this.view.setSelectedTruck(null);
      this.hud.hideInspect();
      return;
    }
    this.showTruck(truck);
    if (!silent) {
      playSfx("click");
      const pos = this.view.truckWorldPos(truck.id);
      if (pos) {
        this.camera.focusNear(pos.x, pos.z, 92);
      } else {
        const stepIdx = Math.max(0, Math.min(truck.path.length - 1, Math.floor(truck.step)));
        const cell = truck.path[stepIdx] ?? truck.depotCell;
        const c = cellCoords(this.city, cell);
        const w = cellToWorld(this.city, c.x, c.y);
        this.camera.focusNear(w.x, w.z, 92);
      }
      this.flash(`Kamera auf ${truck.driverName} (${truck.plate})`);
    }
  }

  private toggleFollowTruck(id: number): void {
    if (this.followTruckId === id) {
      this.followTruckId = null;
      this.flash("LKW-Verfolgung beendet.");
    } else {
      this.followTruckId = id;
      const pos = this.view.truckWorldPos(id);
      if (pos) this.camera.focusNear(pos.x, pos.z);
      this.flash("Kamera folgt dem LKW.");
    }
    this.showTruckById(id, true);
  }

  private focusLogisticsDepot(cell: number): void {
    const { x, y } = cellCoords(this.city, cell);
    const world = cellToWorld(this.city, x, y);
    this.followTruckId = null;
    this.selectedTruckId = null;
    this.view.setSelectedTruck(null);
    playSfx("click");
    this.camera.focusNear(world.x, world.z);
    this.showCell({ x, y });
  }

  private logisticsAction(action: "hire" | "fire"): void {
    if (this.selected < 0) return;
    const index = this.selected;
    playSfx("click");
    this.applyLocal({ type: "logistics", index, action });
    if (this.focus === "cell") this.showCell(cellCoords(this.city, index));
  }

  private buildHouseUpgradesView(index: number) {
    const cap = constructionCapacity(this.city);
    const done = houseUpgradesAt(this.city, index);
    const jobs = houseJobsAt(this.city, index);
    const woodHave = this.city.wood ?? 0;
    return {
      capacityStatus: cap.status,
      firstCompanyCell: cap.firstCompanyCell,
      freeWorkers: cap.freeWorkers,
      totalWorkers: cap.totalWorkers,
      rows: HOUSE_UPGRADE_LIST.map((meta) => {
        if (done.includes(meta.id)) {
          return {
            id: meta.id,
            name: meta.name,
            shortBonus: meta.shortBonus,
            costText: meta.woodCost > 0 ? `${meta.cost.toLocaleString("de-DE")} € · ${meta.woodCost} Holz` : `${meta.cost.toLocaleString("de-DE")} €`,
            status: "done" as const,
            canBuild: false,
          };
        }
        const active = jobs.find((j) => j.upgrade === meta.id);
        if (active) {
          return {
            id: meta.id,
            name: meta.name,
            shortBonus: meta.shortBonus,
            costText: meta.woodCost > 0 ? `${meta.cost.toLocaleString("de-DE")} € · ${meta.woodCost} Holz` : `${meta.cost.toLocaleString("de-DE")} €`,
            status: "building" as const,
            percent: active.status === "driving_to_site" ? 0 : Math.min(99, Math.round((active.progress / Math.max(1, active.totalTicks)) * 100)),
            workerName: active.workerName,
            phaseLabel: active.status === "driving_to_site" ? "Anfahrt zur Baustelle" : constructionPhaseLabel(constructionJobPhase(active)),
            canBuild: false,
          };
        }
        const hasMoney = this.city.funds >= meta.cost;
        const hasWood = meta.woodCost <= 0 || woodHave >= meta.woodCost;
        const canBuild = cap.status === "ready" && hasMoney && hasWood;
        const moneyMissing = Math.max(0, meta.cost - this.city.funds);
        const woodMissing = Math.max(0, meta.woodCost - woodHave);
        const disabledReason =
          cap.status === "no_company" ? "Baufirma fehlt (Baumenü → Logistik)"
          : cap.status === "no_workers" ? "Kein Bauarbeiter in der Baufirma eingestellt"
          : cap.status === "all_busy" ? `Alle ${cap.totalWorkers} Bauarbeiter sind gerade beschäftigt`
          : !hasMoney ? `Fehlen ${moneyMissing.toLocaleString("de-DE")} € in der Kasse`
          : !hasWood ? `Fehlen ${woodMissing} Holz (${meta.woodCost} benötigt)`
          : null;
        return {
          id: meta.id,
          name: meta.name,
          shortBonus: meta.shortBonus,
          costText: meta.woodCost > 0 ? `${meta.cost.toLocaleString("de-DE")} € · ${meta.woodCost} Holz` : `${meta.cost.toLocaleString("de-DE")} €`,
          status: "available" as const,
          canBuild,
          disabledReason,
        };
      }),
    };
  }

  private constructionAction(action: "hire" | "fire"): void {
    if (this.selected < 0) return;
    const index = this.selected;
    playSfx("click");
    this.applyLocal({ type: "construction", index, action });
    if (this.focus === "cell") this.showCell(cellCoords(this.city, index));
  }

  private houseUpgradeAction(upgrade: HouseUpgradeId): void {
    if (this.selected < 0) return;
    const index = this.selected;
    const view = this.buildHouseUpgradesView(index);
    const row = view.rows.find((r) => r.id === upgrade);
    if (row && !row.canBuild && row.status === "available") {
      playSfx("reject");
      this.flash(`${row.name} nicht möglich: ${row.disabledReason ?? "Derzeit gesperrt."}`);
      return;
    }
    playSfx("click");
    this.applyLocal({ type: "houseUpgrade", index, upgrade });
    if (this.focus === "cell") this.showCell(cellCoords(this.city, index));
  }

  private showCar(car: { id?: string; surname: string; driver: string; members: string; label: string; home: number }): void {
    const parked = car.id ? this.view.parkedCar(car.id) : null;
    this.zooView.hide();
    this.parkView.hideGate();
    this.focus = null;
    this.selected = car.home;
    const home = cellCoords(this.city, car.home);
    const family = houseReport(this.city, car.home).find((entry) => entry.surname === car.surname);
    this.setRosterOpen(false);
    this.setChatOpen(false);
    this.shrinkCompactHud("inspect");
    const isUtility = Boolean(car.id?.startsWith("util-"));
    this.hud.showInspect(isUtility ? {
      kind: "car",
      kicker: parked ? "Geparkt · Nutzfahrzeug" : "Nutzfahrzeug",
      title: car.surname,
      stats: [
        { icon: "car", label: "Fahrzeug", value: car.label },
        { icon: "home", label: "Standort", value: `${home.x}, ${home.y}` },
        ...(parked ? [{ icon: "car" as const, label: "Parkplatz", value: `${parked.used} von ${parked.total} belegt` }] : []),
      ],
      families: [],
      hires: [],
      note: car.members && car.members !== car.surname ? `Einsatz: ${car.members}` : "Liefer- und Versorgungsfahrt im Stadtverkehr.",
      budget: null,
      gift: null,
    } : {
      kind: "car",
      kicker: parked ? "Geparkt" : "Unterwegs",
      title: `Familie ${car.surname}`,
      stats: [
        { icon: "car", label: "Wagen", value: car.label },
        { icon: "people", label: "Fahrer", value: car.driver },
        { icon: "home", label: "Wohnort", value: `${home.x}, ${home.y}` },
        ...(parked ? [{ icon: "car" as const, label: "Parkplatz", value: `${parked.used} von ${parked.total} belegt` }] : []),
      ],
      families: family ? [{
        surname: family.surname,
        cars: family.cars.map((entry) => entry.label),
        members: family.members.map((member) => ({
          name: member.name,
          child: member.child,
          education: member.educationLabel,
          job: member.child ? "kein Beruf" : member.job,
          unemployed: member.unemployed,
        })),
      }] : [],
      hires: [],
      note: `Mitfahrt: ${car.members}`,
      budget: null,
      gift: null,
    });
  }

  private snowSystem(): { total: number; running: number; mode: SnowCannonMode | null } {
    const cells = cellsWith(this.city.services, ServiceKind.SnowCannon);
    const modes = new Set([...cells].map((cell) => snowCannonMode(this.city, cell)));
    return { total: cells.length, running: countActiveSnowCannons(this.city), mode: modes.size === 1 ? [...modes][0]! : null };
  }

  private setBudget(value: number): void {
    if (this.selected < 0) return;
    this.applyLocal({ type: "budget", index: this.selected, value });
  }

  private hire(home: number, slot: number): void {
    if (this.selected < 0) return;
    const result = this.applyLocal({ type: "hire", workplace: this.selected, home, slot });
    if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
    if (result.ok) this.showHired(this.selected, [home]);
  }

  private hireShown = { at: -1, time: 0 };

  /** The card steps aside, the new people are drawn into the building, then the card comes back by itself. */
  private showHired(workplace: number, homes: number[]): void {
    if (homes.length === 0 || this.focus !== "cell" || this.walk.active || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const again = this.hireShown.at === workplace && performance.now() - this.hireShown.time < 30_000;
    this.hireShown = { at: workplace, time: performance.now() };
    const { x, y } = cellCoords(this.city, workplace);
    const world = cellToWorld(this.city, x, y);
    if (!again) this.camera.focusNear(world.x, world.z, THREE.MathUtils.clamp(this.camera.distance, 90, 150), this.camera.polar, 7);
    // A tap skips the show
    const skip = (): void => this.view.landStaff();
    const done = (): void => {
      window.removeEventListener("pointerdown", skip, true);
      delete document.body.dataset.hiring;
    };
    this.view.flyStaff(homes, workplace, again, done);
    if (!this.view.staffFlying) return;
    document.body.dataset.hiring = "on";
    window.addEventListener("pointerdown", skip, true);
    playSfx("whoosh");
  }

  /** Fill all free seats of one workplace, or of the whole city (-1). */
  private hireAll(workplace: number): void {
    const before = this.city.posts.slice();
    const result = this.applyLocal({ type: "staff", workplace });
    if (result.ok) {
      const people = result.applied.length;
      const places = new Set(result.applied).size;
      playSfx("cash");
      this.flash(people === 1 ? "1 Person hat eine Stelle gefunden." : places > 1 ? `${people} Leute arbeiten jetzt in ${places} Betrieben.` : `${people} Leute eingestellt.`);
    }
    if (this.focus === "cell" && this.selected >= 0) this.showCell(cellCoords(this.city, this.selected));
    if (!result.ok) return;
    const fresh = new Map<number, number[]>();
    for (let i = 0; i < before.length; i += 1) {
      const post = this.city.posts[i]!;
      if (post > 0 && post !== before[i]) fresh.set(post - 1, [...(fresh.get(post - 1) ?? []), Math.floor(i / POST_SLOTS)]);
    }
    if (workplace >= 0) this.showHired(workplace, fresh.get(workplace) ?? []);
    else {
      // The whole city at once: show it at the workplace in the middle of the picture
      const { x: cx, z: cz } = this.camera.target;
      const away = (cell: number): number => {
        const { x, y } = cellCoords(this.city, cell);
        const world = cellToWorld(this.city, x, y);
        return Math.hypot(world.x - cx, world.z - cz);
      };
      const near = [...fresh.keys()].sort((a, b) => away(a) - away(b))[0];
      if (near !== undefined && !matchMedia("(prefers-reduced-motion: reduce)").matches) this.view.flyStaff(fresh.get(near)!, near, false, () => undefined);
    }
  }

  private setTourismTrack(home: number, slot: number, role: "janitor" | "artist" | "mascot" | "ranger"): void {
    this.applyLocal({ type: "tourism", action: "track", home, slot, role });
    if (this.focus === "cell" && this.selected >= 0) this.showCell(cellCoords(this.city, this.selected));
  }

  private powerDeals(): InspectTrade[] {
    const book = powerBook(this.city);
    const state = this.city.progress?.power;
    if (!state) return [];
    const order = POWER_ORDERS[state.order] ?? POWER_ORDERS[0];
    const short = book.mood === "dark" || book.mood === "flicker";
    const left = state.boost ? Math.max(0, Math.round((state.boost.until - this.city.tick) / 2)) : 0;
    return [
      { id: "power:boost", name: "Notstrom", side: "import", detail: book.boost > 0 ? `Läuft noch ${left} s mit ${book.boost}. Ein Freund kann auch einen anwerfen.` : "Kabel richtig verbinden, dann hilft der Generator eine Minute lang.", price: "Kabel stecken", enabled: short || book.boost > 0, hint: "Nur bei Strommangel nötig. Gerade reicht der Strom." },
      { id: "power:order", name: "Wer zuerst abgeschaltet wird", side: "import", detail: `${order.classes.map((as) => POWER_CLASS_LABEL[as]).join(", dann ")}. Klinik, Polizei und Feuerwehr nie.`, price: "Ändern", enabled: true, hint: null },
      { id: "power:sell", name: "Übrigen Strom verkaufen", side: "export", detail: state.sell ? `Bringt gerade +${book.sale} € je Abrechnung. Bisher ${Math.round(state.sold).toLocaleString("de-DE")} €.` : "Ausgeschaltet. Übriger Strom verfällt.", price: state.sell ? "Ausschalten" : "Einschalten", enabled: true, hint: null },
    ];
  }

  /** Everything about the plant that was tapped, and how it fits into the whole net. */
  private powerStats(index: number): InspectStat[] {
    const book = powerBook(this.city);
    const kind = this.city.services[index]!;
    const mine = book.plants.find((plant) => plant.cell === index);
    const others = new Map<string, { count: number; out: number }>();
    for (const plant of book.plants) {
      if (plant.cell === index) continue;
      const label = PLANTS[plant.kind]!.label;
      const sum = others.get(label) ?? { count: 0, out: 0 };
      sum.count += 1;
      sum.out += plant.out;
      others.set(label, sum);
    }
    const share = book.supply > 0 && mine ? Math.round((mine.out / book.supply) * 100) : 0;
    const why = kind === ServiceKind.WindTurbine ? `Wind hier ${Math.round(windAt(this.city.tick) * windShare(this.city, index) * 100)} %`
      : kind === ServiceKind.SolarPark ? `Sonne ${Math.round(sunAt(this.city.tick) * 100)} %`
      : kind === ServiceKind.WavePlant ? `Wellen ${Math.round(surgeAt(this.city, this.city.tick) * 100)} %`
      : kind === ServiceKind.CoalPlant ? (mine && mine.out >= mine.max ? "Kohle aus dem Bergwerk" : "Keine Kohle: Bergwerk mit Arbeitern fehlt")
      : null;
    return [
      ...(mine ? [
        { icon: "bolt" as const, label: "Liefert jetzt", value: `${mine.out} von ${mine.max} (${share} % der Stadt)`, tone: mine.out > 0 ? "good" as const : "bad" as const },
        ...(why ? [{ icon: "bolt" as const, label: "Warum", value: why }] : []),
      ] : []),
      ...(book.battery.count > 0 ? [{ icon: "bolt" as const, label: "Speicher", value: `${Math.round((book.battery.charge / book.battery.max) * 100)} % · ${book.battery.flow > 0 ? `lädt +${book.battery.flow}` : book.battery.flow < 0 ? `gibt ${-book.battery.flow} ab` : "ruht"}`, tone: "good" as const }] : []),
      { icon: "bolt", label: "Alle zusammen", value: String(book.supply), tone: book.supply >= book.need ? "good" : "bad" },
      { icon: "home", label: "Bedarf jetzt", value: `${book.need} (abends bis ${book.peak})`, tone: book.mood === "good" ? "good" : "bad" },
      ...[...others].map(([label, sum]) => ({ icon: "bolt" as const, label: `${sum.count}× ${label}`, value: String(sum.out) })),
      ...(book.roofs > 0 ? [{ icon: "home" as const, label: "Solardächer", value: String(book.roofs) }] : []),
      ...(book.gift > 0 ? [{ icon: "bolt" as const, label: "Vom Festland", value: String(book.gift) }] : []),
    ];
  }

  /** The cable puzzle: solved well it brings emergency power for a minute. */
  private startGenerator(): void {
    openGeneratorGame((stars) => {
      const res = this.applyLocal({ type: "power", action: "boost", stars });
      if (!res.ok) return;
      playSfx("achievement");
      this.flash(`Generator läuft: +${boostAmount(this.city, stars)} Strom für eine Minute.`);
      if (this.focus === "cell" && this.selected >= 0) this.showCell(cellCoords(this.city, this.selected));
    });
  }

  private lastMood: PowerMood = "good";

  /** Says once what happens with the electricity, not again and again. */
  // ---------------------------------------------------------------- passport

  /** What is being done right now counts towards its stamp. */
  private stepPass(): void {
    const now = performance.now();
    const dt = Math.min(1.5, (now - this.passAt) / 1000);
    this.passAt = now;
    if (!this.playing) return;
    this.paintPass();
    if (!this.pass.next || this.replay.active) return;
    const doing: [string, boolean][] = [
      ["walk", this.walk.active],
      ["car", this.landRide.active && this.landRide.body.kind === "car"],
      ["skate", this.skateRide.active],
      ["bike", this.pitbikeRide.active || (this.landRide.active && this.landRide.body.kind === "bmx")],
      ["snow", this.snowboardRide.active],
      ["surf", this.surfRide.active && this.surfRide.state.mode === "surfing"],
      ["water", this.waterRide.active || this.wakeboardRide.active],
      ["dive", Boolean(this.dive?.active)],
      ["home", Boolean(this.homeView?.active)],
      ["friend", this.mode === "multi" && this.peers.length > 1 && document.querySelector<HTMLElement>("#lobby")?.hidden === true],
    ];
    for (const [id, on] of doing) if (on) this.pass.did(id, dt);
  }

  private tryOut(id: string): void {
    const harbor = this.city.services.indexOf(ServiceKind.Harbor);
    if (id === "walk") this.enterWalkDefault();
    else if (id === "goal") {
      if (!this.walk.active) this.enterWalkDefault();
      if (this.walk.active) this.miniMap.open();
    } else if (id === "car") this.startLandRide("car");
    else if (id === "skate") {
      if (!this.walk.active) this.enterWalkDefault();
      if (this.walk.active) this.startSkating(this.walk.x, this.walk.z, this.walk.yaw + Math.PI);
    }
    else if (id === "bike") this.startCityPitbike();
    else if (id === "surf") this.startSurfing(harbor);
    else if (id === "water") this.startWaterRide("jetski");
    else if (id === "photo") this.openPhoto();
    else if (id === "friend") this.setRosterOpen(true);
    else if (id === "home") {
      const own = (this.city.progress?.homes ?? []).find((home) => home.owner === this.profileId && homeStands(this.city, home));
      if (own) this.enterHome(own);
      else this.setTool("own_bungalow");
    } else if (id === "snow") {
      const lift = this.city.services.indexOf(ServiceKind.SkiLift);
      if (lift >= 0) this.startSnowboarding(lift);
      else this.flash("Dafür braucht die Stadt einen Skilift auf einem Berg.");
    } else this.flash("Tippe lang aufs tiefe Meer und wähl Tauchen. Dafür brauchst du ein Boot am Hafen.");
  }

  // ---------------------------------------------------------------- coming back

  private leftNow(meta: SimMeta): Left {
    return { at: Date.now(), pop: meta.stats.population, funds: Math.round(meta.stats.funds), rank: meta.progress?.rank ?? 0, ach: meta.progress?.ach ?? 0 };
  }

  /** Greets once the city stands there, then remembers now and then how it looks. */
  private stepGreeting(meta: SimMeta): void {
    if (!this.playing || !this.activeCityId || this.playKind === "level" || (this.mode === "multi" && !this.cityReady)) return;
    const now = performance.now();
    if (this.greetAt > 0) {
      if (now < this.greetAt || !wallet.settled || !this.cityHudShown() || document.querySelector("#lobby")?.hasAttribute("hidden") === false || document.querySelector("#news, [role='dialog']:not([hidden]):not([hidden] *)")) return;
      this.greetAt = 0;
      if (!new URLSearchParams(location.search).has("e2e")) this.greet(false);
    } else if (now - this.leftAt > 20_000) {
      this.leftAt = now;
      leaveBehind(localStorage, this.activeCityId, this.leftNow(meta));
    }
  }

  private giftOffered = false;
  /** `asked`: from the bell, for the present alone. */
  private greet(asked: boolean): void {
    const meta = this.currentMeta();
    const old = this.activeCityId ? leftBehind(localStorage, this.activeCityId) : null;
    const back = !asked && old !== null && Date.now() - old.at > AWAY_MS;
    // Nobody gets a card in the very first minutes of an island
    // and it comes by itself once: put off, it waits at the bell, also after the connection was gone for a moment
    const gift = wallet.hasGift && (asked || (!this.giftOffered && (meta.stats.population > 0 || old !== null)));
    if (asked) this.bell.drop("gift");
    if (!back && !gift && !asked) return;
    if (gift) this.giftOffered = true;
    const goal = back && !this.city.relaxed ? currentGoal(this.city.goals) : null;
    const me = this.myName().toLocaleLowerCase("de-DE");
    this.welcome.show({
      title: back ? "Willkommen zurück" : "Tagesgeschenk",
      since: back ? `Seit du ${agoText(old.at)} hier warst` : "",
      changes: back ? changesSince(old, this.leftNow(meta)) : [],
      friends: back ? this.lastPlayed.filter((friend) => friend.seen && friend.seen.at > old.at && friend.seen.city === this.cityLabel() && friend.name.toLocaleLowerCase("de-DE") !== me).map((friend) => friend.name).slice(0, 3) : [],
      next: !goal && back && this.pass.next ? { title: `Schon probiert? ${this.pass.next.title}`, text: `${this.pass.next.text} Noch ${STAMPS.length - this.pass.count} Stempel fehlen dir.`, open: () => this.passCard.show() } : goal ? { title: `Dran ist: ${goal.title}`, text: goal.text, open: () => this.setBriefOpen(true) } : null,
      gift: gift || (asked ? "gone" : false),
    });
  }

  private unpackGift(): ReturnType<ConstructorParameters<typeof Welcome>[0]["take"]> {
    const gift = wallet.takeGift();
    this.bell.drop("gift");
    if (!gift) return null;
    this.bell.add({ icon: "gift", title: `Im Tagesgeschenk: ${"coins" in gift ? `${gift.coins} Taler` : shopItem(gift.item)!.name}`, text: "coins" in gift ? "Liegt auf deinem Konto" : "Gehört jetzt dir" });
    if ("coins" in gift) return { gift, name: `${gift.coins} Taler`, use: gift.coins >= 300 ? "Glückstag!" : "Für den Laden und dein Zuhause", picture: null };
    const item = shopItem(gift.item)!;
    const use = item.kind === "home" ? "Für dein Zuhause, zum Hinstellen" : item.kind === "wear" ? "Zum Anziehen, im Laden unter Klamotten" : "Für deine Bretter, im Laden unter Designs";
    return {
      gift, name: item.name, use,
      picture: (box) => {
        if (item.kind === "home") {
          const img = new Image();
          img.alt = "";
          img.src = new HomePictures(this.view.renderer).of(item.id.slice(2));
          box.append(img);
        } else {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 248;
          box.append(canvas);
          paintShopItem(canvas, item, this.ownAvatar() ?? defaultAvatarForSeed(this.myName()));
        }
      },
    };
  }

  /** Something happens in the city, and how it ended. */
  private watchCalls(): void {
    const calls = this.city.progress?.calls;
    if (!calls || !this.playing) return;
    for (const call of calls.list) {
      if (this.callsSeen.has(call.id)) continue;
      this.callsSeen.add(call.id);
      if (call.drill) continue;
      const title = { fire: "Ein Haus brennt", rescue: "Jemand braucht Hilfe", thief: "Ein Dieb ist unterwegs" }[call.kind];
      this.bell.add({ icon: "warn", title, text: "Antippen und selbst hinfahren", key: `call${call.id}`, open: () => this.callCard.show() });
      if (this.looksFromAbove && !this.duty.active) this.flash(`${title}. Willst du hin? Tipp auf die Glocke.`);
    }
    const last = calls.last;
    if (!last || last.id === this.callEnd) return;
    this.callEnd = last.id;
    this.bell.drop(`call${last.id}`);
    if (!this.callsSeen.has(last.id) || (last.pay === 0 && last.how !== "lost")) return;
    const what = CALL_INFO[last.kind].name;
    this.bell.add(last.how === "lost" ? { icon: "warn", title: `${what}: Niemand war da`, text: `${last.pay.toLocaleString("de-DE")} €. Eine ${CALL_INFO[last.kind].station} hilft beim nächsten Mal.` } : { icon: "good", title: `${what}: Gut gemacht`, text: `Die Stadt dankt mit ${last.pay.toLocaleString("de-DE")} €.` });
  }

  /** Camera rides along with the fire engine, ambulance or patrol car of the city. */
  private followCrew(id: number): void {
    if (!this.looksFromAbove) this.exitSpecialModes({ closePark: true });
    else if (this.tour.active) this.endTour();
    this.followCrewId = id;
    const pos = this.crewLayer.at(id);
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) this.camera.focusNear(pos.x, pos.z, 46, 1);
    this.flash("Die Kamera folgt dem Einsatzfahrzeug. Tippe oder ziehe, um sie zu lösen.");
    if (!this.followCrewArmed) {
      this.followCrewArmed = true;
      const stop = (): void => { this.followCrewId = null; };
      this.canvas.addEventListener("pointerdown", stop, { capture: true });
      this.canvas.addEventListener("wheel", stop, { capture: true, passive: true });
    }
  }

  private startDuty(kind: DutyKind): void {
    this.duty.stop();
    if (kind === "flee") {
      if (!this.landRide.active || this.landRide.body.kind !== "car") this.startLandRide("car");
      if (this.landRide.active) this.duty.flee();
      return;
    }
    const known = (): CityCall | undefined => this.city.progress?.calls?.list.find((call) => call.kind === kind);
    const command: Command = { type: "call", call: { act: "start", kind } };
    // With friends the server picks the place: nothing is guessed here, only waited for
    if (!known()) {
      if (this.mode === "multi") this.socket?.emit("command", { id: crypto.randomUUID(), command });
      else this.applyLocal(command, true);
    }
    const go = (tries: number): void => {
      const call = known();
      if (call) { if (!this.duty.take(call)) this.flash("Dorthin führt keine Straße."); }
      else if (tries > 0) window.setTimeout(() => go(tries - 1), 300);
      else this.flash("Dafür braucht die Stadt erst ein paar Häuser an einer Straße.");
    };
    go(this.mode === "multi" ? 20 : 0);
  }

  /** Behind bars for a moment, then out in front of the station. */
  private arrest(station: number): void {
    const { x, z } = this.camera.target;
    goToJail((broke) => {
      this.flash(broke ? "Ausgebrochen! Nichts wie weg." : "Du bist wieder frei.");
      const at = station >= 0 ? cellCoords(this.city, station) : null;
      const spot = at ? cellToWorld(this.city, at.x, at.y) : { x, z };
      const start = cityStart(this.city, spot.x, spot.z) ?? cityStreetStart(this.city, spot.x, spot.z, 4);
      this.view.setWalking(false);
      if (start) this.commitWalkStart(start.x, start.z, Math.atan2(start.x - spot.x, start.z - spot.z));
    });
  }

  private watchPower(): void {
    const { mood } = powerBook(this.city);
    if (mood === this.lastMood) return;
    const was = this.lastMood;
    this.lastMood = mood;
    if (!document.querySelector<HTMLElement>("#lobby")?.hidden || !this.city.progress?.power) return;
    if (mood === "flicker" || mood === "dark") this.bell.add({ key: "power", icon: "warn", title: mood === "dark" ? "Stromausfall" : "Strom wird knapp", text: "Bau ein Kraftwerk oder einen Speicher, oder tipp ein Kraftwerk an und wirf den Notstrom an." });
    else this.bell.drop("power");
    if (mood === "flicker") this.flash("Strom wird knapp, die Lichter flackern. Kraftwerk oder Speicher bauen, oder Notstrom anwerfen (Kraftwerk antippen).");
    else if (mood === "dark" && was !== "dark") this.flash("Stromausfall in einigen Vierteln. Kraftwerk antippen: Notstrom hilft sofort.");
    else if ((was === "dark") && (mood === "good" || mood === "low")) this.flash("Der Strom ist überall wieder da.");
  }

  private trade(deal: string): void {
    if (this.selected < 0) return;
    if (deal === "power:boost") return this.startGenerator();
    if (deal === "power:sell" || deal === "power:order") {
      const state = this.city.progress?.power;
      if (!state) return;
      this.applyLocal(deal === "power:sell" ? { type: "power", action: "sell", on: !state.sell } : { type: "power", action: "order", order: (state.order + 1) % POWER_ORDERS.length });
      if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
      return;
    }
    if (deal === "sea:boat") {
      this.buildBoat(this.selected);
      return;
    }
    if (deal.startsWith("farm:")) {
      const action = deal.slice(5);
      if (!isFarmAction(action)) return;
      this.applyLocal({ type: "farm", index: this.selected, action });
      if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
      return;
    }
    if (deal.startsWith("mine:")) {
      const action = deal.slice(5);
      if (!isMineAction(action)) return;
      this.applyLocal({ type: "mine", index: this.selected, action });
      if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
      return;
    }
    if (deal.startsWith("lumber:")) {
      const action = deal.slice(7);
      if (!isLumberAction(action)) return;
      this.applyLocal({ type: "lumber", index: this.selected, action });
      if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
      return;
    }
    const listed = TRADE.find((entry) => entry.id === deal);
    const quote = listed ? quoteTrade(this.city, this.selected, listed) : null;
    this.applyLocal({ type: "trade", index: this.selected, deal });
    if (quote && quote.delay <= 0) {
      if (quote.side === "export") this.flash(`Ankunft: +${quote.price.toLocaleString("de-DE")} €`);
      else if (quote.food > 0) this.flash(`Ankunft: +${quote.food} Nahrung`);
    }
    if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
  }

  private canTrade(dealId: string): boolean {
    return this.tradeBlockReason(dealId) === null;
  }

  private tradeBlockReason(dealId: string): string | null {
    if (this.selected < 0) return "Kein Gebäude gewählt.";
    return hubTradeReason(this.city, this.selected, dealId);
  }

  private giveScholarship(): void {
    if (this.selected < 0) return;
    this.applyLocal({ type: "gift", index: this.selected });
    if (this.focus === "cell") this.showCell(cellCoords(this.city, this.selected));
  }

  // ------------------------------------------------------------ 0.139 Forschungsboot & Tauchen

  private myName(): string {
    return this.hud.playerName() || "Du";
  }

  private readonly perf = new PerfRecorder(() => {
    const life = this.view.lifeStats();
    const stats = this.lastStats;
    return {
      doing: this.activity(), level: this.view.gfxLevel().level,
      draw: this.view.lastFrameMs, update: this.view.lastUpdateMs, calls: this.view.drawCalls, triangles: this.view.triangles,
      people: stats?.population ?? 0, money: this.city.funds, buildings: filledCells(this.city.zones).length, roads: filledCells(this.city.roads).length,
      cars: life.cars, walkers: life.pedestrians + life.residents, players: this.mode === "multi" ? this.remoteCursors.size + 1 : 1,
      far: this.camera.distance, hour: ((this.city.tick % DAY_TICKS) / DAY_TICKS) * 24,
    };
  }, () => this.view.gpuName());

  /** What the player is doing, in one or two words. */
  private activity(): string {
    const flags = document.body.dataset;
    const classes = document.body.className;
    return (
      /snowboard/.test(classes) ? "Snowboard"
      : /train-mode/.test(classes) ? "Einschienenbahn"
      : /land-mode/.test(classes) ? (this.landGuest.active ? "Mitfahren" : { car: "Auto", bmx: "BMX", sled: "Schneemobil" }[this.landRide.body.kind])
      : /water-mode/.test(classes) ? WATER_KINDS[this.waterRide.body.kind].name
      : /skate/.test(classes) ? "Skateboard"
      : /wakeboard/.test(classes) ? "Wakeboard"
      : /surf-mode/.test(classes) ? "Surfen"
      : /pitbike/.test(classes) ? "Pitbike"
      : /excavator/.test(classes) ? "Bagger"
      : this.dive ? "Tauchen"
      : flags.park === "on" ? "Erlebnispark"
      : flags.walk === "on" ? "Zu Fuß"
      : this.tool !== "inspect" ? `Stadt, ${this.toolLabel()}`
      : "Stadt");
  }

  /** What is going on right now, for a bug report. */
  private bugScene(): BugScene {
    const flags = { ...document.body.dataset };
    const classes = document.body.className;
    const activity = this.activity();
    const players = this.mode === "multi" ? this.remoteCursors.size + 1 : 1;
    const { x, y, z } = this.camera.camera.position;
    const quality = document.querySelector<HTMLSelectElement>("#gfx-quality")?.value ?? "";
    return {
      label: `${activity}${players > 1 ? ` · ${players} Spieler` : ""} · ${document.querySelector("#clock")?.textContent?.trim() ?? ""} Uhr`,
      version: document.querySelector("#notes-version")?.textContent?.trim() ?? "",
      details: {
        activity,
        mode: this.mode,
        play: this.playKind,
        tool: this.tool,
        selected: this.selected,
        flags,
        classes,
        camera: { x, y, z, targetX: this.camera.target.x, targetZ: this.camera.target.z, distance: this.camera.distance },
        screen: { width: window.innerWidth, height: window.innerHeight, ratio: window.devicePixelRatio, touch: navigator.maxTouchPoints > 0 },
        browser: navigator.userAgent,
        quality,
        frameMs: Math.round(this.view.lastFrameMs),
      },
      city: cityToSave(this.city, this.activeCityId ?? "Stadt", this.activeCityId ?? "stadt"),
    };
  }

  private seaOp(op: SeaOp, quiet = false): ReturnType<typeof applyCommand> {
    return this.applyLocal({ type: "sea", sea: op }, quiet);
  }

  private seaBoat(id: number) {
    return this.city.progress?.sea?.boats.find((boat) => boat.id === id) ?? null;
  }

  /** Another player owns it and is here (steering stays theirs). */
  private foreignBoat(owner: string): boolean {
    if (this.mode !== "multi" || owner === this.myName()) return false;
    return this.netPeers.some((player) => player.name === owner);
  }

  private boatDeal(harbor: number) {
    const reason = boatBlockReason(this.city, harbor);
    const here = this.city.progress?.sea?.boats.filter((boat) => boat.home === harbor).length ?? 0;
    return {
      id: "sea:boat",
      name: "Forschungsboot bauen",
      side: "import" as const,
      detail: "Hinausfahren, tauchen, fischen und Schätze heben.",
      price: `${BOAT_COST.toLocaleString("de-DE")} €`,
      enabled: reason === null,
      hint: reason,
      route: "Werft → Steg",
      goods: "Boot + Harpune",
      time: `${BOAT_BUILD_TICKS / 2} s`,
      capacity: `${here}/${BOATS_PER_HARBOR} am Hafen`,
      profit: "",
    };
  }

  private buildBoat(harbor: number): void {
    const id = this.city.progress?.sea?.seq ?? 1;
    const result = this.seaOp({ op: "build", harbor, who: this.myName() });
    if (!result.ok) return;
    playSfx("horn");
    this.hud.hideInspect();
    this.focus = null;
    this.flash(`Forschungsboot im Bau, fertig in ${BOAT_BUILD_TICKS / 2} s. Damit kommst du auch zu anderen Inseln.`);
    this.seaPanel.show(id);
    // 0.139.2: leave any build tool / pan mode so the next tap on the boat can select it.
    if (this.tool !== "inspect") this.setTool("inspect");
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    const boat = this.seaBoat(id);
    if (boat) this.camera.lookAt(boat.x, boat.z);
  }

  private sellBoat(id: number): void {
    const result = this.seaOp({ op: "sell", boat: id });
    if (!result.ok) return;
    playSfx("cash");
    this.flash(`Fang verkauft: +${(result.bonus ?? 0).toLocaleString("de-DE")} €`);
  }

  private sonar(id: number): string {
    const boat = this.seaBoat(id);
    if (!boat) return "";
    const at = this.seaLayer.boatAt(id) ?? boat;
    if (!this.radar) {
      this.radar = new SonarRadar((cue) => playSfx(cue === "ping" ? "sonarPing" : "sonarBlip"));
      this.view.stage.add(this.radar.group);
    }
    const found = this.radar.start(this.city, at.x, at.z);
    document.body.dataset.sonar = "on";
    // Out and up until the whole disc fits beside (phone: above) the panel
    const tall = this.canvas.clientHeight > this.canvas.clientWidth;
    const wide = tall ? this.canvas.clientWidth / this.canvas.clientHeight : 0.86;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.camera.fov / 2));
    const distance = Math.min(tall ? 620 : 520, (SONAR_RANGE * 0.8) / (half * wide));
    const shift = distance * half * 0.24;
    const { azimuth } = this.camera;
    const [dx, dz] = tall ? [Math.sin(azimuth), Math.cos(azimuth)] : [Math.cos(azimuth), -Math.sin(azimuth)];
    this.camera.focusNear(at.x + dx * shift, at.z + dz * shift, distance, 0.46, 3);
    return found > 0 ? `${sonarText(this.city, boat)}. Tippe auf ein Zeichen, dann fährt das Boot hin.` : sonarText(this.city, boat);
  }

  private seaDivers(): { x: number; z: number }[] {
    return this.netPeers.filter((player) => (player.doing ?? "").startsWith("Taucht")).map((player) => ({ x: player.lookX, z: player.lookZ }));
  }

  /** True if a tap lands on a research boat (generous finger radius). */
  private boatUnderTap(event: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    return this.seaLayer.pickBoat(this.camera.camera, event.clientX, event.clientY, rect, touch ? 64 : 44) >= 0;
  }

  /** Inspect-mode tap: select a boat, or send the selected boat to a water spot. */
  private seaTap(event: PointerEvent): boolean {
    // Taps on real UI (panel, buttons, HUD) bubble up to window: never treat them as a map tap.
    // 0.139.1: only skip actual controls — on iPhone the touch target can be a pass-through layer.
    const target = event.target as Element | null;
    if (target && target !== this.canvas && target.closest?.("button, input, select, textarea, a, label, #sea-panel, #sea-book, #inspector, #dock, #rail, #quest, #brief, #roster, #chat, #timebar, #lobby, #walk-ui, .sheet")) return false;
    const rect = this.canvas.getBoundingClientRect();
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    const id = this.seaLayer.pickBoat(this.camera.camera, event.clientX, event.clientY, rect, touch ? 64 : 44);
    if (id >= 0) {
      playSfx("click");
      if (this.tool !== "inspect") this.setTool("inspect");
      this.hud.hideInspect();
      this.focus = null;
      this.seaPanel.show(id);
      return true;
    }
    const selected = this.seaPanel.selected;
    if (selected < 0) return false;
    const boat = this.seaBoat(selected);
    if (!boat) return false;
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.22), new THREE.Vector3());
    const seaTarget = hit ? clampSeaTarget(this.city, hit.x, hit.z) : null;
    if (!seaTarget) {
      // Real tap on land inside the map: let go of the boat and inspect normally
      this.seaPanel.hide();
      return false;
    }
    if (this.foreignBoat(boat.owner)) {
      this.flash(REASONS.sea_owner!);
      return true;
    }
    if (this.city.tick < boat.readyAt) {
      this.flash(REASONS.sea_building!);
      return true;
    }
    if (boat.divers.length > 0) {
      this.flash(REASONS.sea_diving!);
      return true;
    }
    this.sendBoatTo(boat, seaTarget);
    return true;
  }

  /** 0.190: Raycast a screen point onto water; returns null when clicking on land. */
  private pickWaterSpot(clientX: number, clientY: number): { x: number; z: number; depth: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.22), new THREE.Vector3());
    if (!hit) return null;
    // Check if inside map grid: must be a water cell, never land
    const insideX = hit.x >= -this.city.width && hit.x <= this.city.width;
    const insideZ = hit.z >= -this.city.height && hit.z <= this.city.height;
    if (insideX && insideZ && waterCellAt(this.city, hit.x, hit.z) < 0) return null;
    const seaTarget = clampSeaTarget(this.city, hit.x, hit.z);
    if (!seaTarget) return null;
    if (Math.hypot(hit.x - seaTarget.x, hit.z - seaTarget.z) > 6) return null;
    const shore = seaSpots(this.city).shore;
    const dCell = seaTarget.cell >= 0 ? (shore[seaTarget.cell] ?? 6) : 8;
    const depth = depthFor(dCell);
    return { x: seaTarget.x, z: seaTarget.z, depth };
  }

  /** What is under the shoes: snow, wood, water, street, sand or grass. */
  private footing(x: number, z: number): Sound {
    const at = worldToCell(this.city, x, z);
    if (!at) return "stepSand";
    const cell = cellIndex(this.city, at.x, at.y);
    if (streetTop(this.city, x, z) > 0.06) return "stepWood";
    if (isWater(this.city, cell)) return isBridge(this.city, cell) ? "stepStreet" : "stepWater";
    if (this.city.roads[cell]) return "stepStreet";
    if (snowUnder(this.city, x, z, this.walk.y - WALK_EYE) > 0.04) return "stepSnow";
    if (this.city.services[cell] !== ServiceKind.None && this.city.services[cell] !== ServiceKind.Park) return "stepStreet";
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = at.x + dx;
      const ny = at.y + dy;
      if (nx < 0 || ny < 0 || nx >= this.city.width || ny >= this.city.height || isWater(this.city, cellIndex(this.city, nx, ny))) return "stepSand";
    }
    return "stepGrass";
  }

  private nextSeaVoice = 0;

  /** Dolphins, whales and manatees close by can be heard, on the side they are on. */
  private hearAnimals(time: number): void {
    if (time < this.nextSeaVoice || this.waterRide.active || this.landOn) return;
    const eye = this.camera.camera.position;
    const animal = this.view.seaAnimals.nearest(eye.x, eye.z, 130);
    if (!animal) {
      this.nextSeaVoice = time + 1000;
      return;
    }
    const far = Math.hypot(animal.x - eye.x, animal.y - eye.y, animal.z - eye.z);
    if (far > 130) return;
    const e = this.camera.camera.matrixWorld.elements;
    playSound(animal.kind, (1 - far / 140) * 0.8, (((animal.x - eye.x) * e[0]! + (animal.z - eye.z) * e[2]!) / Math.max(1, far)) * 0.8);
    this.nextSeaVoice = time + (animal.kind === "dolphin" ? 5000 : 14000) + Math.random() * 8000;
  }

  /** Tap on an animal in the water, seen from above or from the beach. */
  private animalTap(event: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const reach = event.pointerType === "mouse" ? 34 : 48;
    const at = new THREE.Vector3();
    let best: AnimalPlace | null = null;
    let dist = reach;
    for (const place of this.view.seaAnimals.places) {
      at.set(place.x, place.y, place.z).project(this.camera.camera);
      if (at.z > 1 || place.up < -5) continue;
      const d = Math.hypot(rect.left + ((at.x + 1) / 2) * rect.width - event.clientX, rect.top + ((1 - at.y) / 2) * rect.height - event.clientY);
      if (d < dist && this.camera.camera.position.distanceTo(new THREE.Vector3(place.x, place.y, place.z)) < 420) { dist = d; best = place; }
    }
    if (!best) return false;
    this.shootAnimal(best);
    return true;
  }

  private shootAnimal(animal: AnimalPlace): void {
    const shot = this.view.photographAnimal(animal.kind, animal.group);
    if (!shot) return;
    playSfx("shutter");
    const money = photoValue(this.city.progress?.sea?.photos, animal.kind, this.city.tick);
    const paid = this.playKind !== "level" && this.seaOp({ op: "photo", kind: animal.kind }, true).ok;
    if (paid && money > 0) wallet.earn("photo", 15);
    this.animalPhoto.show(shot, animal.kind, paid ? money : 0);
  }

  /** The camera button shows up while riding close to an animal. */
  private offerPhoto(): void {
    const me = this.view.jetskis.avoid;
    const animal = me ? this.view.seaAnimals.nearest(me.x, me.z, 38) : null;
    this.nearAnimal = animal;
    this.animalPhoto.offer(animal?.kind ?? null);
  }

  private waterItems(spot: { x: number; z: number; depth: number }): { items: WheelItem[]; more: WheelItem[] } {
    const harborCell = this.city.services.indexOf(ServiceKind.Harbor);
    this.view.surfWaves.sync(this.city);
    this.seaLayer.isMine = (owner) => owner === undefined || !this.foreignBoat(owner);
    const wave = this.view.surfWaves.nearest(spot.x, spot.z);
    const away = wave ? Math.round(Math.hypot(wave.spot.originX - spot.x, wave.spot.originZ - spot.z) / 10) * 10 : 0;
    const ownBoats = (this.city.progress?.sea?.boats ?? []).filter((b) => !this.foreignBoat(b.owner));
    let boat: ResearchBoat | null = null;
    for (const b of ownBoats) {
      if (this.city.tick < b.readyAt || b.divers.length > 0) continue;
      if (!boat || Math.hypot(b.x - spot.x, b.z - spot.z) < Math.hypot(boat.x - spot.x, boat.z - spot.z)) boat = b;
    }
    // A friend is down there already: join them at their boat
    const mate = (this.city.progress?.sea?.boats ?? []).find((b) => b.divers.length > 0 && !b.divers.includes(this.myName()) && (!boat || Math.hypot(b.x - spot.x, b.z - spot.z) < 120));
    const noDive = mate ? "" :
      spot.depth < 2 ? "Zu flach zum Tauchen"
        : ownBoats.length === 0 ? (harborCell >= 0 ? "Erst Boot am Hafen bauen" : "Erst Hafen und Boot bauen")
          : boat ? "" : ownBoats.some((b) => this.city.tick < b.readyAt) ? "Boot wird noch gebaut" : "Alle Boote unterwegs";
    // The way shows at once, before anything is sent
    const way = boat ? waterPath(this.city, boat.x, boat.z, spot.x, spot.z) : null;
    if (boat && way) this.seaLayer.setPlan(boat.id, way);
    const far = boat && way ? metresLeft(routeMetres(boat.x, boat.z, way)) : "";
    // Close to a route the boat takes that one
    const route = (this.city.progress?.routes ?? []).find((entry) => pathNear(routePath(entry.points), spot.x, spot.z).dist < 40) ?? null;
    const items: WheelItem[] = [
      { id: "wake", label: "Wakeboard", image: "wake", note: route ? route.name : "Hier im Kreis", onPick: () => this.startWakeboarding(harborCell, "rider", { x: spot.x, z: spot.z }, route) },
      { id: "dive", label: mate ? "Mittauchen" : "Tauchen", image: "dive", off: noDive || undefined, note: mate ? `Bei ${mate.divers.join(" und ")}` : far ? `Boot kommt, ${far}` : "Boot kommt hin", onPick: () => { if (mate) this.startDive(mate.id); else if (boat) this.startAutoDiveTo(boat, spot); } },
    ];
    if (wave) items.unshift({ id: "surf", label: "Surfen", image: "surf", note: `${away < 70 ? "Hier" : `In ${away} m`}, ${Math.round(wave.metres)} m hoch`, onPick: () => this.startSurfing(harborCell, { x: spot.x, z: spot.z }) });
    items.push({ id: "drive", label: "Fahrzeuge", image: "jetski", note: "Jetski, Kite, Segelboot", items: [
      { id: "jetski", label: "Jetski", image: "jetski", note: "Freunde mitziehen", onPick: () => this.startWaterRide("jetski", spot) },
      { id: "kite", label: "Kitesurfen", image: "kite", note: "Mit dem Wind", onPick: () => this.startWaterRide("kite", spot) },
      { id: "sail", label: "Segelboot", image: "sail", note: "Mit dem Wind", onPick: () => this.startWaterRide("sail", spot) },
      { id: "boat", label: "Forschungsboot", image: "sail", note: "Am Ufer aussteigen", onPick: () => this.startWaterRide("boat", spot) },
    ] });
    const more: WheelItem[] = [];
    const animal = this.view.seaAnimals.nearest(spot.x, spot.z, 60);
    if (this.view.seaAnimals.nearest(spot.x, spot.z, 160, "dolphin")) items.push({ id: "ride", label: "Delfin", image: "dolphin", note: "Reiten, festhalten!", onPick: () => this.startWaterRide("dolphin", spot) });
    if (animal) more.push({ id: "animal", label: ANIMAL_NAMES[animal.kind][1], image: "dolphin", note: "Foto machen", onPick: () => this.shootAnimal(animal) });
    const fishOrigin = pickFishingOrigin(this.city, spot.x, spot.z);
    items.push({
      id: "fish",
      label: "Angeln",
      image: "angeln",
      off: fishOrigin.ok ? undefined : fishOrigin.reason,
      note: fishOrigin.ok ? `${fishOrigin.dist} m Wurf · ${fishOrigin.fromLabel}` : fishOrigin.reason,
      onPick: () => {
        if (fishOrigin.ok) this.offerFishing(fishOrigin, spot.x, spot.z, spot.depth);
        else this.flash(fishOrigin.reason);
      },
    });
    if (boat && way) items.push({ id: "send", label: "Boot holen", image: "boat", note: `${far} Fahrt`, onPick: () => this.sendBoatTo(boat, spot) });
    return { items, more };
  }

  private ensureAutoDiveBar(): HTMLElement {
    if (this.autoDiveBar) return this.autoDiveBar;
    const bar = document.createElement("div");
    bar.id = "auto-dive-bar";
    bar.className = "auto-dive-bar";
    bar.hidden = true;
    bar.innerHTML = `
      <span class="adb-text">Forschungsboot fährt zum Tauchplatz…</span>
      <button type="button" class="adb-cancel">Abbrechen</button>`;
    bar.querySelector(".adb-cancel")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.cancelPendingAutoDive();
      this.flash("Anfahrt zum Tauchplatz abgebrochen.");
    });
    document.body.append(bar);
    this.autoDiveBar = bar;
    this.autoDiveTextEl = bar.querySelector(".adb-text") as HTMLElement | null;
    return bar;
  }

  private sendBoatTo(boat: ResearchBoat, spot: { x: number; z: number }): void {
    if (!this.seaOp({ op: "move", boat: boat.id, x: spot.x, z: spot.z }).ok) return;
    playSfx("toggle");
    this.seaLayer.sonar(spot.x, spot.z);
    if (gameSpeed() === 0) this.flash("Zeit ist pausiert – starte die Zeit, damit das Boot losfährt.");
  }

  private startAutoDiveTo(boat: ResearchBoat, spot: { x: number; z: number; depth: number }): void {
    // Already right there? Dive immediately!
    if (Math.hypot(boat.x - spot.x, boat.z - spot.z) < 4.5 && boat.path.length === 0) {
      this.startDive(boat.id);
      return;
    }
    const res = this.seaOp({ op: "move", boat: boat.id, x: spot.x, z: spot.z });
    if (!res.ok) return;
    this.pendingAutoDive = { boatId: boat.id, x: spot.x, z: spot.z };
    this.seaLayer.setAutoDiveTarget(boat.id, spot.x, spot.z);
    this.seaLayer.sonar(spot.x, spot.z);
    playSfx("toggle");
    const bar = this.ensureAutoDiveBar();
    const txt = bar.querySelector(".adb-text") as HTMLElement | null;
    if (txt) {
      txt.textContent =
        gameSpeed() === 0
          ? "Zeit pausiert – starte die Zeit, damit das Boot zum Tauchplatz fährt."
          : "Forschungsboot fährt zum Tauchplatz…";
    }
    bar.hidden = false;
  }

  private cancelPendingAutoDive(): void {
    this.pendingAutoDive = null;
    this.seaLayer.clearAutoDiveTarget();
    if (this.autoDiveBar) this.autoDiveBar.hidden = true;
  }

  private updatePendingAutoDive(): void {
    const req = this.pendingAutoDive;
    if (!req) return;
    const boat = this.seaBoat(req.boatId);
    if (!boat || boat.divers.length > 0 || this.foreignBoat(boat.owner)) {
      this.cancelPendingAutoDive();
      return;
    }
    // 0.193: If the target water tile inside the grid was filled/reclaimed during approach, cancel cleanly.
    const gx = Math.floor(req.x / CELL_SIZE + this.city.width / 2);
    const gy = Math.floor(req.z / CELL_SIZE + this.city.height / 2);
    if (gx >= 0 && gy >= 0 && gx < this.city.width && gy < this.city.height && waterCellAt(this.city, req.x, req.z) < 0) {
      this.cancelPendingAutoDive();
      this.flash("Tauchplatz wurde aufgeschüttet – Anfahrt abgebrochen.");
      return;
    }
    // If boat was redirected elsewhere by the player, cancel auto-dive
    if (boat.path.length >= 2) {
      const endX = boat.path[boat.path.length - 2]!;
      const endZ = boat.path[boat.path.length - 1]!;
      if (Math.hypot(endX - req.x, endZ - req.z) > 8) {
        this.cancelPendingAutoDive();
        return;
      }
      const txt = this.autoDiveTextEl;
      if (txt) {
        const dist = metresLeft(routeMetres(boat.x, boat.z, boat.path));
        const nextText =
          gameSpeed() === 0
            ? "Zeit pausiert – starte die Zeit für die Anfahrt."
            : `Forschungsboot fährt zum Tauchplatz, noch ${dist}`;
        if (txt.textContent !== nextText) txt.textContent = nextText;
      }
      return;
    }
    if (Math.hypot(boat.x - req.x, boat.z - req.z) < 5.5) {
      const boatId = req.boatId;
      this.cancelPendingAutoDive();
      if (boatDepth(this.city, boat) < 2) {
        this.flash("Hier ist es zu flach zum Tauchen.");
        return;
      }
      this.startDive(boatId);
    } else {
      this.cancelPendingAutoDive();
    }
  }

  private diveBlocked(x: number, z: number): boolean {
    const boat = this.seaBoat(this.diveBoat);
    if (boat && Math.hypot(x - boat.x, z - boat.z) > DIVE_RADIUS) {
      const now = performance.now();
      if (now - this.diveEdgeNote > 4000) {
        this.diveEdgeNote = now;
        this.diveToast("Die Leine reicht nicht weiter. Zurück Richtung Boot.");
      }
      return true;
    }
    return (this.dive?.floorAt(x, z) ?? -5) > -0.9;
  }

  // ------------------------------------------------------------------ Zuhause

  private get canLiveHere(): boolean { return this.playing && this.playKind !== "level" && !!this.profileId; }
  private homeAt(cell: number): Home | undefined { return this.city.progress?.homes?.find((home) => home.cell === cell && homeStands(this.city, home)); }
  private get ownHomes(): Home[] { return (this.city.progress?.homes ?? []).filter((home) => home.owner === this.profileId); }

  private homeList: { of: unknown; rev: number; places: Place[] } = { of: null, rev: -1, places: [] };
  /** Signs only for houses that stand; looked up again when something was built. */
  private homePlaces(): Place[] {
    const homes = this.city.progress?.homes;
    const list = this.homeList;
    if (list.of === homes && list.rev === this.city.revision) return list.places;
    const places = (homes ?? []).filter((home) => homeStands(this.city, home)).map((home): Place => {
      const at = cellCoords(this.city, home.cell);
      const { x, z } = cellToWorld(this.city, at.x, at.y);
      return { id: home.cell, name: homeTitle(home, this.profileId), kind: 0, x, z };
    });
    this.homeList = { of: homes, rev: this.city.revision, places: JSON.stringify(places) === JSON.stringify(list.places) ? list.places : places };
    return this.homeList.places;
  }

  private dwellingOf(cell: number): InspectView["dwelling"] {
    const home = this.homeAt(cell);
    if (!home) return null;
    const mine = home.owner === this.profileId;
    const acts: { act: HomeAct; text: string }[] = [{ act: "enter", text: mine ? "Hineingehen" : this.hostIn(home) ? "Klingeln" : `${home.name} besuchen` }];
    if (this.canLiveHere && mayFurnish(home, this.profileId, this.myName())) acts.push({ act: "move", text: "Versetzen" }, { act: "remove", text: "Abbauen" });
    return { cell, acts };
  }

  private homeAct(cell: number, act: HomeAct): void {
    const home = this.homeAt(cell);
    if (!home) return;
    if (act === "enter") return this.enterHome(home);
    if (act === "move") {
      this.hud.hideInspect();
      this.setTool(`own_${HOME_KINDS[home.kind]!.id}` as ToolId);
      this.homeToMove = home;
      return void this.flash("Tippe ein freies Feld an, dort zieht das Haus hin.");
    }
    if (!this.applyLocal({ type: "home", owner: home.owner, home: { ...home, cell: -1 }, place: true }).ok) return;
    playSfx("demolish");
    this.hud.hideInspect();
    this.flash("Abgebaut. Stell es jederzeit wieder auf, die Möbel kommen mit.");
  }

  /** The house of a friend picked up to be put down elsewhere. */
  private homeToMove: Home | null = null;
  private get ownTool(): number { return HOME_KINDS.findIndex((kind) => this.tool === `own_${kind.id}`); }
  private toolHome(): Home | undefined {
    const kind = this.ownTool;
    return this.homeToMove?.kind === kind ? this.homeToMove : this.ownHomes.find((home) => home.kind === kind);
  }

  /** What it says before building, and why it cannot. */
  private ownHomeOffer(): { label: string; problem: string | null } {
    const kind = HOME_KINDS[this.ownTool]!;
    if (!this.canLiveHere) return { label: "Bauen", problem: "Ein eigenes Haus gibt es nur in freien Städten." };
    const home = this.toolHome();
    if (home) return { label: homeStands(this.city, home) ? "Hierher umziehen" : "Hier aufstellen", problem: null };
    if ((this.city.progress?.homes?.length ?? 0) >= HOMES_MAX) return { label: "Bauen", problem: "In dieser Stadt gibt es schon genug eigene Häuser." };
    if (wallet.owns(`b_${kind.id}`)) return { label: "Hier aufstellen", problem: null };
    const short = kind.price - wallet.coins;
    return { label: `Kaufen · ${kind.price} Taler`, problem: short > 0 ? `Dir fehlen noch ${short.toLocaleString("de-DE")} Taler. Die gibt es für Tricks, Ziele und Fotos.` : null };
  }

  private buildHome(cell: number, rot?: number): void {
    const { problem } = this.ownHomeOffer();
    const kind = this.ownTool;
    const owner = this.profileId;
    const info = HOME_KINDS[kind];
    if (problem || !owner || !info) {
      playSfx("reject");
      return this.flash(problem ?? "Hier geht das nicht.");
    }
    const old = this.toolHome();
    if (!old && !wallet.owns(`b_${info.id}`)) {
      if (wallet.buy(`b_${info.id}`) !== "ok") return void playSfx("reject");
      playSfx("cash");
    }
    const home: Home = old ? { ...old, cell } : { ...freshHome(owner, this.myName(), cell, kind), boards: ownedDesigns().slice(-12) };
    const done = this.applyLocal({ type: "home", owner: home.owner, home, place: true, ...(rot === undefined ? {} : { rot }) }).ok;
    if (this.mode === "multi") this.socket?.emit("unlock");
    if (!done) return void playSfx("reject");
    playSfx("achievement");
    this.setTool("inspect");
    this.flash(old ? "Umgezogen! Alles steht wieder an seinem Platz." : `${homeTitle(home, owner)} steht. Tippe es an und geh hinein.`);
    this.showCell(cellCoords(this.city, cell));
  }

  /** In which house each of the others was seen last. */
  private readonly seenHome = new Map<string, number>();
  /** The one who lives there is in there right now. */
  private hostIn(home: Home): boolean {
    return this.mode === "multi" && this.netPeers.some((player) => !this.isSelfPlayer(player.id) && player.name === home.name && player.doing === "Zuhause" && (this.seenHome.get(player.id) ?? home.cell) === home.cell);
  }
  private ringing: { cell: number; at: number } | null = null;
  private receiveBell(name: string, act: unknown, cell: number): void {
    const view = this.homeView;
    if (act === "ring" && view?.active && view.mine && view.home.cell === cell) view.ring(name, () => this.socket?.emit("peer", { k: "h", act: "open", cell }));
    else if (act === "open" && this.ringing?.cell === cell && performance.now() - this.ringing.at < 60_000) this.enterHome(this.homeAt(cell), true);
  }

  /** Records of the city on the shelf of whoever lives there. */
  private cupsOf(home: Home): Cup[] {
    const { marks, you } = this.races.view();
    const mine = home.owner === this.profileId;
    return MARK_KINDS.flatMap((kind) => {
      const place = (marks[kind.id] ?? []).findIndex((entry) => (mine && you ? entry.who === you : entry.name === home.name));
      return place < 0 || place > 2 ? [] : [{ place: place + 1, text: `${MARK_SPORTS[kind.sport]}: ${kind.name}|${markText(kind.id, marks[kind.id]![place]!.score)}` }];
    }).sort((a, b) => a.place - b.place);
  }

  private honoursOf(home: Home): Honours {
    return { cups: this.cupsOf(home), fish: this.city.progress?.fishing?.records ?? {}, game: this.city.progress?.hunting?.records ?? {} };
  }

  /** Where one stands in front of the house. */
  private atHome(cell: number): { x: number; z: number; yaw: number } | null {
    const at = cellCoords(this.city, cell);
    return cityWalkNear(this.city, at.x, at.y, this.camera.azimuth) ?? (() => {
      const { x, z } = cellToWorld(this.city, at.x, at.y);
      return cityStreetStart(this.city, x, z, 14);
    })();
  }

  private ensureHome(): HomeView {
    this.homeView ??= new HomeView({
      renderer: this.view.renderer,
      canvas: this.canvas,
      city: () => this.city,
      craft: (id) => {
        const { ok } = this.applyLocal({ type: "craft", id });
        if (ok) this.huntingStore.loadFromSave(this.city.progress?.hunting);
        return ok;
      },
      low: () => this.view.gfxLevel().level === "low",
      night: () => this.view.nightNow,
      around: (scene) => this.drawAround(scene),
      avatar: () => this.ownAvatar() ?? defaultAvatarForSeed(this.myName()),
      sign: nameSign,
      friends: () => (this.mode === "multi" ? this.netPeers.filter((player) => !this.isSelfPlayer(player.id)).map((player) => player.name) : []),
      save: (home) => void this.applyLocal({ type: "home", owner: home.owner, home }),
      heart: (cell, give) => {
        if (this.mode !== "multi" || this.playKind === "level") return;
        this.socket?.emit("heart", give ? { cell } : { cell, ask: true });
        if (give) playSfx("click");
      },
      tell: (act, more = {}) => {
        if (this.mode === "multi") this.socket?.emit("peer", { k: "h", act, cell: this.homeView!.home.cell, ...more });
      },
      ride: (kind) => {
        const from = this.atHome(this.homeView!.home.cell) ?? undefined;
        if (kind === "pitbike") this.startCityPitbike(from);
        else if (kind === "sled" && from && snowUnder(this.city, from.x, from.z) < 0.12) this.flash("Vor dem Haus liegt kein Schnee.");
        else this.startLandRide(kind, from);
      },
      mates: (home) => this.bondsOf(home.owner).filter((bond) => bond.lives === home.kind).map((bond) => ({ id: bond.id, name: bond.name, look: this.personLook(bond.id, bond.name), dear: this.pairOf(home.owner) === bond.id })),
      talk: (mate) => this.talkCard.show({ ...mate, note: "Wohnt hier" }),
      talking: () => this.talkCard.open,
      hush: () => this.talkCard.close(),
      left: () => {
        delete document.body.dataset.mine;
        delete document.body.dataset.home;
        this.view.hideLot(-1);
        this.view.renderer.toneMappingExposure = this.homeExposure;
        this.view.renderer.shadowMap.needsUpdate = true;
        this.resize();
        const from = this.homeCame;
        this.homeCame = null;
        if (from) this.commitWalkStart(from.x, from.z, from.yaw);
      },
    });
    return this.homeView;
  }
  private bondsOf(owner: string | null): Bond[] { return (this.city.progress?.bonds ?? []).filter((bond) => bond.owner === owner); }
  /** The same clothes as on the street. */
  private personLook(id: string, name: string): AvatarConfig { return avatarOfLook(this.view.lookOfPerson(id, name), id); }
  private readonly talkCard = new TalkCard({
    day: () => Math.floor(this.city.tick / DAY_TICKS),
    bond: (id) => this.bondsOf(this.profileId).find((bond) => bond.id === id) ?? null,
    save: (partner, change) => {
      if (!this.profileId) return null;
      const old = this.bondsOf(this.profileId).find((bond) => bond.id === partner.id);
      const bond = cleanBond({ owner: this.profileId, id: partner.id, name: partner.name, hearts: 0, lives: -1, talked: -1, gave: -1, ate: -1, ...old, by: this.myName(), ...change });
      return bond && this.applyLocal({ type: "bond", bond }).ok ? bond : null;
    },
    pay: (amount) => (this.activeCityId && !this.activeCityId.startsWith("schau-") ? wallet.give(this.activeCityId, amount) : Promise.resolve(false)),
    houses: () => this.ownHomes.filter((home) => homeStands(this.city, home) && this.bondsOf(home.owner).filter((bond) => bond.lives === home.kind).length < HOUSEMATES).map((home) => ({ kind: home.kind, name: HOME_KINDS[home.kind]!.name })),
    home: () => !!this.homeView?.active && this.homeView.mine,
    wed: (id) => {
      const pair = coupleOf(this.city.progress?.couples, id);
      return pair ? (pair.a === this.profileId ? "me" : "other") : coupleOf(this.city.progress?.couples, this.profileId) ? "other" : null;
    },
    marry: (partner) => this.chooseWedding({ id: partner.id, name: partner.name, look: partner.look }),
    part: () => { if (this.profileId) this.applyLocal({ type: "part", who: this.profileId }); },
    closed: () => { this.offerWait = 0; },
  });
  /** Who somebody is married to. */
  private pairOf(who: string | null): string | null {
    const pair = coupleOf(this.city.progress?.couples, who);
    return pair && who ? partnerOf(pair, who).id : null;
  }
  private tunesAt = 0;
  readonly tunes = new Soundtrack(
    (song) => {
      playRecord(song);
      recordLevel(0.62, 1);
    },
    (name) => showSong(name, {
      next: () => this.tunes.skip(performance.now() / 1000),
      off: () => {
        setAudioSettings({ songsOn: false });
        this.tunes.stop();
        hideSong();
        this.flash("Lieder aus. Wieder an: Einstellungen, Klang.");
      },
    }),
  );
  private stepTunes(time: number): void {
    if (time - this.tunesAt < 400) return;
    this.tunesAt = time;
    const { musicOn, songsOn, muted } = getAudioSettings();
    const place = musicOn && songsOn && !muted && !this.wedding.active && !this.homeView?.active ? this.tunePlace() : null;
    // At home and at a wedding somebody else puts the record on
    if (!place && this.tunes.song >= 0 && (this.wedding.active || this.homeView?.active)) {
      this.tunes.song = -1;
      this.tunes.stop();
      return hideSong();
    }
    this.tunes.step(place, time / 1000);
    if (this.tunes.song < 0) hideSong();
  }
  private tunePlace(): TunePlace | null {
    if (!this.playing) return null;
    if (this.parkView.isOpen) return "park";
    if (this.dive?.active || this.seaworld?.active || this.voyage?.active) return "sea";
    if (this.mineScene?.active) return null;
    if (this.balloon.active || this.plane.active) return "air";
    if (this.surfRide.active) return "surf";
    if (this.trainRide.active) return "train";
    if (this.waterRide.active) return this.waterRide.body.kind === "sail" || this.waterRide.body.kind === "dolphin" ? "sail" : "water";
    if (this.wakeboardRide.active) return "wake";
    if (this.snowboardRide.active) return "snow";
    if (this.skateRide.active) return "skate";
    if (this.pitbikeRide.active) return "moto";
    if (this.landRide.active) return this.landRide.body.kind === "sled" ? "snow" : this.landRide.body.kind;
    return this.landGuest.active ? "car" : null;
  }
  readonly wedding: WeddingShow = new WeddingShow({
    fests: () => this.view.fests,
    city: () => this.city,
    me: () => this.profileId,
    playing: () => this.playing,
    away: () => !!(this.homeView?.active || this.mineScene?.active || this.seaworld?.active || this.voyage?.active || this.dive?.active || this.parkView.isOpen),
    clear: () => {
      this.mateShown = null;
      if (this.followId) this.stopFollow();
      this.homeView?.exit();
      this.exitSpecialModes({ closePark: true });
      if (this.tool !== "inspect") this.setTool("inspect");
      this.hud.hideInspect();
      this.focus = null;
    },
    pose: (x, y, z, yaw, pitch, fov) => this.camera.setWalkPose(x, y, z, yaw, pitch, fov),
    ground: (x, z) => Math.max(cityGroundY(this.city, x, z), SURF_WATER_Y),
    end: (x, z) => {
      this.camera.endWalk();
      this.camera.focusNear(x, z, 62, 1);
    },
    song: (on) => {
      playRecord(on ? SONGS.findIndex((song) => song.id === "hochzeit") : -1);
      recordLevel(on ? 0.8 : 0, 1);
    },
    light: (on) => {
      if (on) {
        const { hour, weather } = devTune();
        if (hour === 17.2 && weather === "clear") return;
        this.dayBefore = { hour, weather };
        setDevPreview({ hour: 17.2, weather: "clear" });
      } else if (this.dayBefore) {
        setDevPreview(this.dayBefore);
        this.dayBefore = null;
      }
    },
  });
  private dayBefore: Pick<DevTune, "hour" | "weather"> | null = null;
  private readonly wedSheet = new WedSheet();
  /** Chooses the place and says yes for both. */
  private chooseWedding(b: { id: string; name: string; look: AvatarConfig | null }): void {
    const { profileId } = this;
    if (!profileId) return;
    const pair: Couple = { a: profileId, an: this.myName(), al: { ...this.ownAvatar() } as unknown as Couple["al"], b: b.id, bn: b.name, bl: b.look ? { ...b.look } as unknown as Couple["bl"] : null, day: 0, fest: 0 };
    const problem = wedProblem(this.city, pair);
    if (problem) return this.flash(problem);
    this.wedSheet.show(b.name.split(" ")[0]!, this.weddingSpots(), (place) => {
      const { ok } = this.applyLocal({ type: "wed", pair, x: place.x, z: place.z }, true);
      return ok ? null : wedProblem(this.city, pair) ?? "Dort ist kein Platz mehr. Nehmt einen anderen.";
    });
  }
  private weddingSpots(): WedPlace[] {
    const { city } = this;
    const at = (cell: number): { x: number; z: number } => { const c = cellCoords(city, cell); return cellToWorld(city, c.x, c.y); };
    const here = this.walk.active ? { x: this.walk.x, z: this.walk.z } : { x: this.camera.target.x, z: this.camera.target.z };
    const near: WedPlace[] = [];
    let beach = -1;
    let peak = -1;
    let close = Infinity;
    for (let i = 0; i < city.terrain.length; i += 1) {
      if (isWater(city, i)) continue;
      const c = cellCoords(city, i);
      if (isBeach(city, i)) {
        const w = cellToWorld(city, c.x, c.y);
        const d = Math.hypot(w.x - here.x, w.z - here.z);
        if (d < close) { close = d; beach = i; }
      } else if (peak < 0 || cellHeight(city, c.x, c.y) > cellHeight(city, cellCoords(city, peak).x, cellCoords(city, peak).y)) peak = i;
    }
    if (beach >= 0) near.push({ name: "Am Strand", ...at(beach) });
    const own = this.ownHomes.find((home) => homeStands(city, home));
    if (own) near.push({ name: "Bei uns zu Hause", ...at(own.cell) });
    const hall = city.services.indexOf(ServiceKind.CityHall);
    if (hall >= 0) near.push({ name: "Am Rathaus", ...at(hall) });
    const park = city.services.indexOf(ServiceKind.Park);
    if (park >= 0) near.push({ name: "Im Park", ...at(park) });
    if (peak >= 0 && cellHeight(city, cellCoords(city, peak).x, cellCoords(city, peak).y) > 25) near.push({ name: "Hoch oben am Berg", ...at(peak) });
    near.push({ name: "Hier in der Nähe", ...here });
    return wedPlaces(city, near);
  }
  /** Question to a friend: who, and when. */
  private wooed: { id: string; at: number } | null = null;
  private wooCall: { id: string; name: string; at: number } | null = null;
  private woo(act: "woo" | "yes", to: string): void { this.socket?.emit("peer", { k: "h", act, cell: 0, to, who: this.profileId }); }
  private receiveWoo(act: "woo" | "yes", playerId: string, name: string, body: { to?: unknown; who?: unknown }): void {
    if (body.to !== this.playerId || typeof body.who !== "string") return;
    if (act === "woo") {
      this.wooCall = { id: playerId, name, at: performance.now() };
      this.liftInviteAt = 0;
      playSfx("achievement");
    } else if (this.wooed?.id === playerId && performance.now() - this.wooed.at < 90_000) {
      this.wooed = null;
      playSfx("win");
      this.flash(`${name} hat Ja gesagt!`);
      this.chooseWedding({ id: body.who, name, look: this.lookOf(playerId) });
    }
  }
  private heartOf(peer: PublicPlayer): "ask" | "wait" | "mine" | null {
    const couples = this.city.progress?.couples;
    const pair = coupleOf(couples, this.profileId);
    if (pair) return partnerOf(pair, this.profileId!).name === peer.name ? "mine" : null;
    if (couples?.some((one) => one.an === peer.name || one.bn === peer.name)) return null;
    return this.wooed?.id === peer.id && performance.now() - this.wooed.at < 60_000 ? "wait" : "ask";
  }

  private person: TalkPartner | null = null;
  /** 0..1 how close the camera is, and how long it still turns to whoever talks. */
  private talkNear = 0;
  private talkTurn = 1.2;
  /** Whoever is talked to stands still; walking away ends it. */
  private frameTalk(dt: number): void {
    const id = this.talkCard.open;
    const near = id ? 1 : 0;
    this.view.talkingTo = id;
    this.talkNear = Math.abs(near - this.talkNear) < 0.004 ? near : this.talkNear + (near - this.talkNear) * (1 - Math.exp(-dt * 5));
    if (!id) this.talkTurn = 1.2;
    if (!id || this.homeView?.active) return;
    const at = this.walk.active ? this.view.holdPerson(id, 1.2, this.walk.x, this.walk.z) : null;
    if (!at || Math.hypot(at.x - this.walk.x, at.z - this.walk.z) > 6) return this.talkCard.close();
    // Look over to them once, after that the view is free again
    if (this.talkTurn <= 0) return;
    this.talkTurn -= dt;
    this.walk.turnTo(at.x, at.z, -0.12, dt);
  }

  private homeExposure = 1;
  private homeGone = 0;
  /** On foot at the door before. */
  private homeCame: { x: number; z: number; yaw: number } | null = null;

  private enterHome(home: Home | undefined, invited = false): void {
    if (!home || this.homeView?.active) return;
    if (!homeStands(this.city, home)) return void this.flash("Das Haus steht nicht mehr.");
    if (!invited && home.owner !== this.profileId && this.hostIn(home)) {
      this.ringing = { cell: home.cell, at: performance.now() };
      this.socket?.emit("peer", { k: "h", act: "ring", cell: home.cell });
      playSound("bell", 0.6);
      return void this.flash(`Du klingelst bei ${home.name}.`);
    }
    this.ringing = null;
    const came = this.walk.active ? { x: this.walk.x, z: this.walk.z, yaw: this.walk.yaw + Math.PI } : null;
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    if (this.tool !== "inspect") this.setTool("inspect");
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.focus = null;
    showCoopInvite(null);
    this.homeCame = came;
    this.outlook.cell = -1;
    this.garden.slow = 0;
    this.homeExposure = this.view.renderer.toneMappingExposure;
    this.view.renderer.toneMappingExposure = 1;
    document.body.dataset.mine = "on";
    document.body.dataset.home = "on";
    this.resize();
    const mine = home.owner === this.profileId;
    if (mine) {
      // New designs since the last time go up on the wall
      const boards = ownedDesigns().slice(-12);
      if (boards.join() !== home.boards.join() || home.name !== this.myName()) {
        this.applyLocal({ type: "home", owner: home.owner, home: { ...home, boards, name: this.myName() } }, true);
        home = this.ownHomes.find((one) => one.kind === home!.kind) ?? home;
      }
    }
    this.ensureHome().enter(home, mine, mayFurnish(home, this.profileId, this.myName()), this.honoursOf(home));
    const shown = home;
    void this.races.refresh().then(() => {
      if (this.homeView?.active && this.homeView.home.cell === shown.cell) this.homeView.show(this.honoursOf(shown));
    });
    setAudioMode("normal");
    playSfx("toggle");
  }

  /** What stands outside the windows of a home: pictures of the town from its place, one in each frame, now and then new ones. */
  private readonly outlook = { side: 0, next: 0, cell: -1, floor: -1, turn: 0, at: new THREE.Vector3(), picture: null as HTMLCanvasElement | null };
  private lookOutside(): void {
    const o = this.outlook;
    const view = this.homeView!;
    const renderer = this.view.renderer;
    const now = performance.now();
    const floor = view.isUpstairs ? 1 : 0;
    if (o.cell !== view.home.cell || o.floor !== floor) {
      const { x, z, turn } = this.homeLies(view.home.cell);
      // Match actual interior window eye height (ground floor +1.7 m, upper floor +5.16 m) so the city outside has natural 1:1 proportions
      const eyeH = floor > 0 && HOME_KINDS[view.home.kind]?.up ? 5.16 : 1.7;
      Object.assign(o, { side: 0, next: 0, cell: view.home.cell, floor, turn });
      o.at.set(x, cityGroundY(this.city, x, z) + eyeH, z);
    }
    if (now < o.next || view.editing || document.hidden || (this.garden.slow < 1 && view.scene && !view.scene.indoors)) return;
    const low = this.view.gfxLevel().level === "low";
    const size = low ? 512 : 1024;
    if (o.picture?.height !== size) {
      o.picture = document.createElement("canvas");
      o.picture.width = size * 4;
      o.picture.height = size;
      o.side = 0;
    }
    const [bright, shadows] = [renderer.toneMappingExposure, renderer.shadowMap.needsUpdate];
    renderer.toneMappingExposure = this.homeExposure;
    if (o.side === 0) {
      this.view.update(0.05, o.at);
      this.homeExposure = renderer.toneMappingExposure;
    }
    this.view.pins = false;
    this.view.lookAround(o.at, o.side, o.picture);
    renderer.toneMappingExposure = bright;
    if (shadows) renderer.shadowMap.needsUpdate = true;
    o.side += 1;
    if (o.side < 4) return;
    o.side = 0;
    o.next = now + (low ? 90_000 : 30_000);
    view.scene?.outside(o.picture, o.turn);
  }

  /** Middle of a home in the town, and where its front door looks. */
  private homeLies(cell: number): { x: number; z: number; turn: number } {
    const spot = cellCoords(this.city, cell);
    const { x, z } = cellToWorld(this.city, spot.x, spot.y);
    const drawn = this.view.gardens.turnOf(cell);
    if (drawn !== null) return { x, z, turn: drawn };
    const street = this.atHome(cell);
    return { x, z, turn: street ? Math.round(Math.atan2(street.x - x, street.z - z) / (Math.PI / 2)) * (Math.PI / 2) : 0 };
  }

  /** Somebody in the garden or on the balcony of their home, as the town sees them: behind the house. Null = in a room. */
  private inGarden(p: SnowboardPosePayload): SnowboardPosePayload | null {
    const room = roomAt(p.x, p.z);
    const cell = Number(p.trick.split(/[:@]/)[1]);
    if (!room || !isOpen(room) || !(cell >= 0 && cell < this.city.zones.length)) return null;
    const { x, z, turn } = this.homeLies(cell);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    // The garden is bigger than the plot in the town: moved together onto the strip behind the house
    const side = ((p.x - (room.x0 + room.x1) / 2) / (room.x1 - room.x0)) * 8.6;
    const back = room.id === "garden" ? -2.4 + ((p.z - room.z1) / (room.z1 - room.z0)) * 2.3 : -4.7;
    const [wx, wz] = [x + side * c + back * s, z + back * c - side * s];
    return { ...p, x: wx, y: cityGroundY(this.city, wx, wz) + Math.max(0, p.y), z: wz, yaw: p.yaw + turn, gear: p.gear === "skate" ? "skate" : "walk", trick: p.trick.split("@")[1] ? `@${p.trick.split("@")[1]}` : "" };
  }

  /** In the garden the real town goes on all around, drawn behind the hedge. Too slow for it: the picture of it stays. */
  private readonly garden = { slow: 0, at: 0, cam: new THREE.PerspectiveCamera(), look: new THREE.Vector3() };
  private drawAround(scene: HomeScene): boolean {
    const g = this.garden;
    const now = performance.now();
    const gap = now - g.at;
    g.at = now;
    if (scene.indoors || scene.editing || g.slow >= 1) {
      this.view.hideLot(-1);
      return false;
    }
    // Three seconds in a row below 16 pictures: this device cannot do it
    if (gap < 1000) g.slow = Math.max(0, g.slow + (gap > 62 ? gap : -gap * 2) / 3000);
    if (g.slow >= 1 && !location.search.includes("e2e")) return false;
    g.slow = Math.min(g.slow, 0.99);
    const o = this.outlook;
    const renderer = this.view.renderer;
    const from = scene.camera;
    const [s, c] = [Math.sin(o.turn), Math.cos(o.turn)];
    const up = this.homeView!.isUpstairs;
    const mid = up ? UP - 3 : 0;
    // The plot in the town is smaller than the garden: walking moves the view only a little
    const [px, pz] = [(from.position.x - mid) * 0.12, (from.position.z + (up ? 5 : 14)) * 0.12];
    g.cam.copy(from, false);
    g.cam.near = 4;
    g.cam.far = 6000;
    g.cam.updateProjectionMatrix();
    g.cam.position.set(o.at.x + px * c + pz * s, o.at.y - 1.7 + Math.max(0.5, from.position.y), o.at.z + pz * c - px * s);
    g.cam.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, o.turn).multiply(from.quaternion);
    g.cam.updateMatrixWorld();
    const [bright, shadows] = [renderer.toneMappingExposure, renderer.shadowMap.needsUpdate];
    renderer.toneMappingExposure = this.homeExposure;
    renderer.shadowMap.needsUpdate = false;
    g.cam.getWorldDirection(g.look).setY(0).normalize().multiplyScalar(7).add(g.cam.position).setY(0);
    this.view.update(Math.min(0.1, gap / 1000), g.look);
    this.homeExposure = renderer.toneMappingExposure;
    this.view.pins = false;
    this.view.hideLot(this.homeView!.home.cell);
    this.view.render(g.cam, true);
    renderer.toneMappingExposure = bright;
    renderer.shadowMap.needsUpdate = shadows;
    return true;
  }

  private frameHome(dt: number, time: number): void {
    const view = this.homeView!;
    const home = this.city.progress?.homes?.find((entry) => entry.owner === view.home.owner && entry.kind === view.home.kind);
    const gone = !home || !homeStands(this.city, home) || home.cell !== view.home.cell;
    // Right after moving in, an older state of the city may still come from the server
    this.homeGone = gone ? this.homeGone + dt : 0;
    if (gone && this.homeGone > 4) {
      view.exit();
      this.flash(home && homeStands(this.city, home) ? "Das Haus steht jetzt woanders." : "Das Haus wurde abgebaut.");
      return;
    }
    if (home && !gone) view.sync(home);
    this.lookOutside();
    view.frame(dt);
    this.emitFigure(time);
    this.emitPresence(time, false);
  }

  // ------------------------------------------------------------------ Meereswelt

  private showSeaworld(): void {
    const tank = this.city.progress?.sea?.tank ?? [];
    const kinds = new Set(tank.map((fish) => fish.species)).size;
    this.hud.showInspect({
      kind: "field",
      kicker: "Freizeit · 3×3 Felder",
      title: "Meereswelt",
      stats: [
        { icon: "home", label: "Fische im Becken", value: `${tank.length} von ${TANK_MAX}` },
        { icon: "work", label: "Verschiedene Arten", value: String(kinds) },
        { icon: "box", label: "Eintritt", value: tank.length > 0 ? `+${seaworldIncome(this.city)} € alle 2 s` : "erst mit Fischen", tone: tank.length > 0 ? "good" : "bad" },
      ],
      families: [],
      hires: [],
      seaworld: { fish: tank.length, max: TANK_MAX },
      note: tank.length > 0 ? "Je mehr verschiedene Arten, desto mehr Leute wollen hinein." : "Fische fangen, am Boot auf „Behalten“ tippen: Dann ziehen sie hier ein.",
      budget: null,
      gift: null,
      canRotate: false,
    });
  }

  /** A boat of one's own that is built and not out with divers. */
  private ownBoat(): ResearchBoat | null {
    const own = (this.city.progress?.sea?.boats ?? []).filter((one) => one.owner === this.myName() && this.city.tick >= one.readyAt);
    return own.find((one) => !one.divers.length) ?? own[0] ?? null;
  }

  /** What is missing for a trip, or false when a boat is ready. */
  private noBoat(): boolean {
    if (this.ownBoat()) return false;
    const building = (this.city.progress?.sea?.boats ?? []).some((one) => one.owner === this.myName());
    const harbor = this.city.services.indexOf(ServiceKind.Harbor);
    this.flash(building ? "Dein Forschungsboot ist noch im Bau, gleich geht es los." : harbor >= 0 ? "Dafür brauchst du ein Forschungsboot. Bau es hier am Hafen." : "Dafür brauchst du einen Hafen und ein Forschungsboot.");
    if (!building && harbor >= 0) {
      const cell = cellCoords(this.city, harbor);
      const at = cellToWorld(this.city, cell.x, cell.y);
      this.camera.focusNear(at.x, at.z);
      this.showCell(cell);
    }
    return true;
  }

  /** The sea map, from wherever one looks for the other islands. */
  private sailAway(): void {
    if (!this.noBoat()) this.openSeaMap(this.ownBoat()!.id);
  }

  private findBoat(): void {
    if (this.noBoat()) return;
    const boat = this.ownBoat()!;
    const at = this.seaLayer.boatAt(boat.id) ?? boat;
    this.hud.hideInspect();
    this.focus = null;
    this.camera.focusNear(at.x, at.z, 90);
    this.seaPanel.show(boat.id);
  }

  private openSeaMap(boat: number): void {
    const voyage = this.ensureVoyage();
    if (!this.seaBoat(boat)) return;
    playSfx("toggle");
    voyage.openMap(this.city.gen?.seed ?? 1, this.cityLabel());
  }

  private ensureVoyage(): VoyageView {
    return (this.voyage ??= new VoyageView({
      renderer: this.view.renderer,
      canvas: this.canvas,
      low: () => this.view.gfxLevel().level === "low",
      avatar: () => this.ownAvatar() ?? defaultAvatarForSeed(this.myName()),
      sound: (cue) => playSfx(({ click: "toggle", throw: "whoosh", hit: "punch", win: "goal", cash: "cash", splash: "splash" } as const)[cue]),
      pay: (amount) => wallet.earn("goal", amount),
      wipe: (then) => {
        this.seaWipe(true);
        window.clearTimeout(this.moveIn);
        this.moveIn = window.setTimeout(() => {
          then();
          this.seaWipe(false);
        }, 560);
      },
      others: () => this.otherIslands(),
      visit: (code) => this.sailTo(code),
      online: () => this.mode === "multi",
      book: () => this.isleBook(),
      market: {
        seed: () => this.city.gen?.seed ?? 1,
        problem: (day, deal) => {
          const store = this.guest ? this.homeStore : this.city;
          return store ? barterProblem(store, day, deal) : "Geht wieder, wenn du von zuhause losfährst";
        },
        away: () => this.guest,
        swap: (day, deal) => {
          const town = Math.floor(deal / DEALS_A_DAY);
          if (this.guest) return this.loadCargo(day, deal);
          const { get } = dealAt(this.city, day, deal)!;
          if (this.guest || !this.applyLocal({ type: "barter", day, deal }).ok) return null;
          if (town) this.isleBook().favour(town);
          return get.good === "taler" ? wallet.earn("goal", get.n) : 0;
        },
        stock: (good) => goodStock((this.guest && this.homeStore) || this.city, good),
        code: () => (this.mode === "multi" && !this.guest ? this.activeCityId : null),
        offers: () => this.marketOffers(),
        move: (move) => this.marketMove(move),
        sound: (cue) => playSfx(cue === "no" ? "reject" : cue === "cash" ? "cash" : "toggle"),
      },
      started: () => {
        this.keptFrom = { boat: this.seaPanel.selected, distance: this.camera.distance };
        this.exitSpecialModes({ closePark: true });
        if (this.panMode) this.setPanMode(false);
        if (this.orbitMode) this.setOrbitMode(false);
        this.seaPanel.hide();
        this.hud.closeOverlays();
        this.hud.hideInspect();
        this.focus = null;
        showCoopInvite(null);
        this.seaworldExposure = this.view.renderer.toneMappingExposure;
        this.view.renderer.toneMappingExposure = 1;
        document.body.dataset.mine = "on";
        document.body.dataset.seaworld = "on";
        this.resize();
        setAudioMode("normal");
      },
      left: () => {
        delete document.body.dataset.mine;
        delete document.body.dataset.seaworld;
        this.view.renderer.toneMappingExposure = this.seaworldExposure;
        this.resize();
        this.backToBoat();
      },
    }));
  }

  private ensureSeaworld(): SeaworldView {
    this.seaworld ??= new SeaworldView({
      renderer: this.view.renderer,
      canvas: this.canvas,
      low: () => this.view.gfxLevel().level === "low",
      avatar: () => this.ownAvatar() ?? defaultAvatarForSeed(this.myName()),
      sign: nameSign,
      sell: (fish) => {
        const res = this.seaOp({ op: "untank", fish });
        if (!res.ok) return;
        playSfx("cash");
        this.seaworld?.sync(this.city.progress?.sea?.tank ?? []);
      },
      sound: (cue) => playSfx(({ splash: "splash", happy: "achievement", click: "toggle" } as const)[cue]),
      left: () => {
        delete document.body.dataset.mine;
        delete document.body.dataset.seaworld;
        this.view.renderer.toneMappingExposure = this.seaworldExposure;
        setAudioMode("normal");
        this.resize();
        this.seaWipe(false);
        // Came with a catch: back to the boat it was on
        this.backToBoat();
      },
      brought: () => {
        this.seaWipe(true);
        window.clearTimeout(this.moveIn);
        this.moveIn = window.setTimeout(() => this.seaworld?.exit(), 560);
      },
    });
    return this.seaworld;
  }

  /** Into the hall; with `arriving` the new fish move in first. */
  private enterSeaworld(arriving: readonly number[] = []): void {
    const cell = this.city.services.indexOf(ServiceKind.Seaworld);
    if (cell < 0 || this.seaworld?.active) return;
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.focus = null;
    showCoopInvite(null);
    this.seaworldExposure = this.view.renderer.toneMappingExposure;
    this.view.renderer.toneMappingExposure = 1;
    // Same hidden bars as underground
    document.body.dataset.mine = "on";
    document.body.dataset.seaworld = "on";
    this.resize();
    const sea = this.city.progress?.sea;
    this.ensureSeaworld().enter(sea?.tank ?? [], sea?.book ?? {}, arriving);
    setAudioMode("normal");
    playSfx("toggle");
  }

  private frameSeaworld(dt: number, time: number): void {
    const world = this.seaworld!;
    if (!this.city.services.includes(ServiceKind.Seaworld)) {
      world.exit();
      this.flash("Die Meereswelt wurde abgerissen.");
      return;
    }
    world.sync(this.city.progress?.sea?.tank ?? []);
    world.frame(dt);
    this.emitFigure(time);
    this.emitPresence(time, false);
  }

  /** Fish from the hold into the tank: flight to the Meereswelt, a wave over the picture, then the show. */
  private keptFrom = { boat: -1, distance: 0 };

  private backToBoat(): void {
    const { boat, distance } = this.keptFrom;
    this.keptFrom = { boat: -1, distance: 0 };
    const home = this.seaBoat(boat);
    if (!home) return;
    this.camera.returnTo(home.x, home.z, distance);
    this.seaPanel.show(boat);
  }

  /** On the way to the Meereswelt: a button that stays at the boat instead. */
  private keepSkip(on: boolean): void {
    document.querySelector("#keep-skip")?.remove();
    if (!on) return;
    const skip = document.createElement("button");
    skip.id = "keep-skip";
    skip.type = "button";
    skip.textContent = "Überspringen";
    skip.addEventListener("click", () => {
      window.clearTimeout(this.moveIn);
      this.keepSkip(false);
      this.seaWipe(false);
      this.backToBoat();
    });
    document.body.append(skip);
  }

  private keepFish(boat: number, species: string[]): void {
    const before = new Set((this.city.progress?.sea?.tank ?? []).map((fish) => fish.id));
    if (!this.seaOp({ op: "keep", boat, species, who: this.myName() }).ok) return;
    const fresh = (this.city.progress?.sea?.tank ?? []).filter((fish) => !before.has(fish.id)).map((fish) => fish.id);
    const cell = this.city.services.indexOf(ServiceKind.Seaworld);
    this.noteMilestone(species.length === 1 ? `hat ${itemName(species[0]!)} in die Meereswelt gebracht` : `hat ${species.length} Fische in die Meereswelt gebracht`);
    this.seaPanel.hide();
    this.hud.hideInspect();
    this.keptFrom = { boat, distance: this.camera.distance };
    const at = cellToWorld(this.city, cell % this.city.width, Math.floor(cell / this.city.width));
    this.camera.focusNear(at.x, at.z, 60);
    this.keepSkip(true);
    playSfx("whoosh");
    window.clearTimeout(this.moveIn);
    this.moveIn = window.setTimeout(() => {
      this.seaWipe(true);
      this.moveIn = window.setTimeout(() => {
        this.keepSkip(false);
        this.enterSeaworld(fresh);
        this.seaWipe(false);
      }, 560);
    }, 1350);
  }

  /** A wave that fills the picture (on) and runs out again (off). */
  private seaWipe(on: boolean): void {
    let wave = document.querySelector<HTMLElement>("#sea-wipe");
    if (!wave) {
      if (!on) return;
      wave = document.createElement("div");
      wave.id = "sea-wipe";
      wave.setAttribute("aria-hidden", "true");
      wave.innerHTML = '<svg viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 40V22Q25 2 50 22T100 22T150 22T200 22T250 22T300 22T350 22T400 22V40Z"/></svg><i></i>';
      document.body.append(wave);
      void wave.offsetWidth;
    }
    if (on) {
      wave.className = "";
      void wave.offsetWidth;
      wave.className = "up";
    } else if (wave.className === "up") wave.className = "gone";
  }

  // ------------------------------------------------------------------ 0.192 Walkable Underground Mine

  private enterMine(cell: number): void {
    if (this.mineScene?.active) return;
    if (this.city.zones[cell] !== Zone.Mine || this.city.levels[cell] <= 0) {
      this.flash("Kein Bergwerk auf diesem Feld.");
      return;
    }
    this.exitSpecialModes({ closePark: true });
    if (this.panMode) this.setPanMode(false);
    if (this.orbitMode) this.setOrbitMode(false);
    this.hud.closeOverlays();
    this.hud.hideInspect();
    this.focus = null;

    const status = mineStatus(this.city, cell);
    const activeMats = mineMaterials(this.city, cell);
    const explore = mineCellExplore(this.city, cell);
    const passages = minePassages(this.city, cell);
    const staff = employeesAt(this.city, cell);
    if (!this.mineScene) {
      this.mineScene = new MineScene(this.view.renderer, this.view.gfxLevel().level === "low", nameSign);
    }
    showCoopInvite(null);
    this.mineCell = cell;
    this.minePoseKey = "";
    this.mineSyncIn = 0;
    this.mineNearbyWallId = -1;
    this.mineSessionSteel = 0;
    this.mineSessionFunds = 0;
    this.mineExposure = this.view.renderer.toneMappingExposure;
    this.view.renderer.toneMappingExposure = 1.08;

    this.mineScene.open(passages, explore.blasted, explore.discovered, activeMats, staff.length, Boolean(status?.shaft), {
      onHarvest: (mat, assisted, full) => this.handleMineHarvest(mat, assisted, full),
      onRepeat: (blasted, discovered) => {
        for (const [action, mask] of [["blast", blasted], ["discover", discovered]] as const) {
          for (let passage = 0; passage < MINE_PASSAGE_COUNT; passage += 1) {
            if (mask & (1 << passage) && !this.applyLocal({ type: "mine", index: this.mineCell, action, passage }, true).ok) return false;
          }
        }
        return true;
      },
      onLost: () => this.showMineYieldPopup("Die Sprengung hat nicht geklappt. Versuch es noch einmal.", "#e06c50", false),
      onAct: (act, passage, power) => this.sendMine({ cell: this.mineCell, act, passage, power }),
      onEnableMaterial: (mat) => {
        if (this.mineCell < 0) return;
        if (mineVeinCount(this.city, this.mineCell, mat) <= 0) return;
        const cur = mineMaterials(this.city, this.mineCell);
        if (!cur.includes(mat)) this.toggleMineMaterial(mat);
      },
      onBlastComplete: (passageId) => this.handleMineBlastComplete(passageId),
      onDiscover: (passageId) => this.handleMineDiscover(passageId),
    });

    document.body.dataset.mine = "on";
    const hud = this.ensureMineHud();
    hud.hidden = false;
    this.syncMineHudButtons();
    this.attachMineInput();
    this.resize();
    setAudioMode("mine");
    playSfx("toggle");
  }

  private exitMine(): void {
    if (!this.mineScene?.active) return;
    const cell = this.mineCell;
    this.mineCleanup?.();
    this.mineCleanup = null;
    this.mineDrag = null;
    this.mineNearbyWallId = -1;
    if (this.mineDiscoverTimer !== null) {
      window.clearTimeout(this.mineDiscoverTimer);
      this.mineDiscoverTimer = null;
    }
    this.sendMine({ cell, gone: true });
    this.mineScene.close();
    this.mineCell = -1;
    delete document.body.dataset.mine;
    if (this.mineHud) this.mineHud.hidden = true;
    setAudioMode("normal");
    this.view.renderer.toneMappingExposure = this.mineExposure;
    this.resize();
    if (cell >= 0 && this.city.zones[cell] === Zone.Mine && this.city.levels[cell] > 0) {
      this.selected = cell;
      this.showCell({ x: cell % this.city.width, y: Math.floor(cell / this.city.width) });
    }
    const parts: string[] = [];
    if (this.mineSessionSteel > 0) parts.push(`+${this.mineSessionSteel} Stahl`);
    if (this.mineSessionFunds > 0) parts.push(`+${this.mineSessionFunds.toLocaleString("de-DE")} €`);
    this.flash(parts.length > 0 ? `Zurück an der Oberfläche · Ausbeute: ${parts.join(" · ")}` : "Zurück an der Oberfläche.");
  }

  private toggleMineMaterial(mat: MineMaterial): void {
    if (this.mineCell < 0 || !this.mineScene?.active) return;
    if (mineVeinCount(this.city, this.mineCell, mat) <= 0) {
      this.showMineYieldPopup("Erst diese Erzader im Stollen entdecken!", "#f0a238", false);
      playSfx("reject");
      return;
    }
    this.applyLocal({ type: "mine", index: this.mineCell, action: "toggleMat", material: mat });
    const after = mineMaterials(this.city, this.mineCell);
    this.mineScene.setActiveMaterials(after);
    this.syncMineHudButtons();
    playSfx("toggle");
  }

  private handleMineHarvest(mat: MineMaterial, assisted: boolean, full: boolean): void {
    if (this.mineCell < 0 || !this.mineScene?.active) return;
    const steelBefore = this.city.steel ?? 0;
    const fundsBefore = this.city.funds;
    this.applyLocal({ type: "mine", index: this.mineCell, action: "harvest", material: mat, ...(full ? { full } : {}) }, true);
    const steelGain = Math.max(0, (this.city.steel ?? 0) - steelBefore);
    const fundsGain = Math.max(0, this.city.funds - fundsBefore);
    this.mineSessionSteel += steelGain;
    this.mineSessionFunds += fundsGain;
    const spec = mineMaterialSpec(mat);
    const chunks: string[] = [];
    if (steelGain > 0) chunks.push(`+${steelGain} Stahl`);
    if (fundsGain > 0) chunks.push(`+${fundsGain.toLocaleString("de-DE")} €`);
    if (chunks.length === 0) chunks.push(spec.id === "iron" ? "Stahllager voll" : spec.rewardLabel);
    this.showMineYieldPopup(`${full ? "Volle Lore! " : ""}${spec.short}: ${chunks.join(" · ")}`, spec.accent, assisted);
  }

  private triggerMineBlast(passageId?: number): void {
    if (this.mineCell < 0 || !this.mineScene?.active) return;
    if (this.mineScene.isBlasting()) return;
    const id = passageId ?? this.mineNearbyWallId;
    if (id < 0) {
      this.showMineYieldPopup("Lauf näher an eine brüchige Felswand!", "#f0a238", false);
      playSfx("reject");
      return;
    }
    const check = canBlastMinePassage(this.city, this.mineCell, id);
    if (!check.ok) {
      this.showMineYieldPopup(check.hint ?? "Kann hier nicht sprengen.", "#e06c50", false);
      playSfx("reject");
      return;
    }
    this.mineScene.startBlast(id);
  }

  private handleMineBlastComplete(passageId: number): void {
    if (this.mineCell < 0 || !this.mineScene?.active) return;
    const res = this.applyLocal({ type: "mine", index: this.mineCell, action: "blast", passage: passageId });
    const explore = mineCellExplore(this.city, this.mineCell);
    const activeMats = mineMaterials(this.city, this.mineCell);
    this.mineScene.addExploration(explore.blasted, explore.discovered, activeMats);
    this.syncMineHudButtons();
    if (res.ok) {
      const spec = minePassages(this.city, this.mineCell)[passageId];
      this.showMineYieldPopup(`${spec?.label ?? "Stollen"} freigesprengt — lauf hinein!`, "#f6c967", true);
    }
  }

  private handleMineDiscover(passageId: number): void {
    if (this.mineCell < 0 || !this.mineScene?.active) return;
    const fundsBefore = this.city.funds;
    const res = this.applyLocal({ type: "mine", index: this.mineCell, action: "discover", passage: passageId }, true);
    if (!res.ok) return;
    const fundsGain = Math.max(0, this.city.funds - fundsBefore);
    this.mineSessionFunds += fundsGain;
    this.announceMineFind(passageId, fundsGain);
    const explore = mineCellExplore(this.city, this.mineCell);
    const activeMats = mineMaterials(this.city, this.mineCell);
    this.mineScene.addExploration(explore.blasted, explore.discovered, activeMats);
    this.syncMineHudButtons();
  }

  private sendMine(message: MineMessage): void {
    if (this.mode === "multi" && this.peers.length > 1) this.socket?.emit("mine", message);
  }

  /** Where friends are underground, with or without the own figure beside them. */
  private readonly mineFriends = new Map<string, { cell: number; name: string; at: number }>();
  private minePoseAt = 0;
  private minePoseKey = "";
  private mineSyncIn = 0;

  private receiveMine(payload: unknown): void {
    const message = cleanMineMessage(payload);
    const { playerId: id, name } = (payload ?? {}) as { playerId?: unknown; name?: unknown };
    if (!message || typeof id !== "string" || !id || id === this.playerId) return;
    const here = Boolean(this.mineScene?.active) && message.cell === this.mineCell;
    if (message.gone) {
      this.mineFriends.delete(id);
      this.mineScene?.removeFriend(id);
      return;
    }
    const who = typeof name === "string" && name ? name : "Mitspieler";
    this.mineFriends.set(id, { cell: message.cell, name: who, at: performance.now() });
    if (!here) return;
    if (message.act) this.mineScene!.friendAct(id, message.act, message.passage!, message.power ?? 0);
    else this.mineScene!.setFriend(id, who, this.lookOf(id) ?? defaultAvatarForSeed(id), message.x!, message.z!, message.yaw!);
  }

  /** Own steps to the friends, their changes into this scene. */
  private shareMine(dt: number, time: number): void {
    const mine = this.mineScene!;
    this.mineSyncIn -= dt;
    if (this.mineSyncIn <= 0) {
      this.mineSyncIn = 0.2;
      const explore = mineCellExplore(this.city, this.mineCell);
      const key = `${explore.blasted}:${explore.discovered}:${this.city.skills[this.mineCell]}`;
      const found = mine.syncWithCity(explore.blasted, explore.discovered, mineMaterials(this.city, this.mineCell), 0.2);
      for (const id of found) this.announceMineFind(id, 0);
      if (key !== this.mineSeen) {
        this.mineSeen = key;
        this.syncMineHudButtons();
      }
      // The first of us down here counts what the miners bring up
      mine.autoLead = this.mode !== "multi" || mine.friendIds().every((id) => id > this.playerId);
    }
    if (time - this.minePoseAt < 90) return;
    const { x, z, yaw } = mine.pose;
    const key = `${x.toFixed(2)}:${z.toFixed(2)}:${yaw.toFixed(2)}`;
    if (key === this.minePoseKey && time - this.minePoseAt < 1000) return;
    this.minePoseKey = key;
    this.minePoseAt = time;
    this.sendMine({ cell: this.mineCell, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 100) / 100 });
  }

  private mineSeen = "";

  /** Banner for a new vein or treasure; without a bonus a friend has found it (the money is in the same till). */
  private announceMineFind(passageId: number, fundsGain: number): void {
    const own = fundsGain > 0;
    const bonus = own ? ` · +${fundsGain} € Fundprämie` : " · von deinem Mitspieler gefunden";
    const spec = minePassages(this.city, this.mineCell)[passageId];
    if (spec?.kind === "vein" && spec.material) {
      const mSpec = mineMaterialSpec(spec.material);
      const count = mineVeinCount(this.city, this.mineCell, spec.material);
      const total = mineTotalVeinCount(this.city, this.mineCell, spec.material);
      const title = total > 1
        ? `Neue ${mSpec.name}-Ader entdeckt! (${count}/${total})`
        : `${mSpec.name}-Ader entdeckt!`;
      const sub = count > 1
        ? `+${Math.round((count - 1) * 45)} % Ertrag${bonus}`
        : `Arbeiter starten automatisch${bonus}`;
      this.showMineDiscoverBanner(title, sub, mSpec.accent);
      if (own) this.noteMilestone(`hat eine ${mSpec.name}-Ader in der Mine entdeckt`);
    } else if (spec?.kind === "cache") {
      this.showMineDiscoverBanner(
        `${spec.cacheLabel ?? "Kristall-Fund"} entdeckt!`,
        own ? `Schatz geborgen · +${fundsGain.toLocaleString("de-DE")} €` : "Dein Mitspieler hat den Schatz geborgen",
        "#78e4ff",
      );
      if (own) this.noteMilestone("hat einen Kristall-Schatz in der Mine gefunden");
    }
  }

  private showMineDiscoverBanner(title: string, sub: string, accent: string): void {
    const banner = this.mineHud?.querySelector(".mine-discover-banner") as HTMLElement | null;
    if (!banner) return;
    const tEl = banner.querySelector("strong");
    const sEl = banner.querySelector("span");
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = sub;
    banner.style.borderColor = accent;
    banner.hidden = false;
    if (this.mineDiscoverTimer !== null) window.clearTimeout(this.mineDiscoverTimer);
    this.mineDiscoverTimer = window.setTimeout(() => {
      banner.hidden = true;
      this.mineDiscoverTimer = null;
    }, 3400);
  }

  /** One blow at the vein in reach; the button and the space bar only say when. */
  private strikeMine(): void {
    const mine = this.mineScene;
    if (!mine?.active || this.mineCell < 0) return;
    const hit = mine.strike();
    if (!hit) {
      if (!mine.atVein) {
        this.showMineYieldPopup(mineDiscoveredMaterials(this.city, this.mineCell).length ? "Geh nah an eine Erzader heran." : "Erst einen Gang aufsprengen und eine Erzader finden.", "#f0a238", false);
        playSfx("reject");
      }
      return;
    }
    const word = this.mineHud?.querySelector(".mine-hit") as HTMLElement | null;
    if (!word) return;
    word.textContent = hit === "perfect" ? "Volltreffer!" : hit === "good" ? "Gut" : "Zu früh oder zu spät";
    word.dataset.hit = hit;
    word.getAnimations().forEach((a) => a.cancel());
    word.animate([{ opacity: 1, transform: "translate(-50%, 6px) scale(1.12)" }, { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.25 }, { opacity: 0, transform: "translate(-50%, -14px)" }], { duration: 700 });
  }

  private attachMineInput(): void {
    this.mineCleanup?.();
    const canvas = this.canvas;
    const onPointerDown = (e: PointerEvent) => {
      if (!this.mineScene?.active) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      this.mineDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      // A blow counts when the finger comes down, not when it leaves
      if (this.mineScene.atVein && this.mineScene.pickAt(e.clientX, e.clientY, canvas.getBoundingClientRect())?.kind === "vein") {
        this.strikeMine();
        this.mineDrag.moved = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.mineScene?.active || !this.mineDrag || e.pointerId !== this.mineDrag.id) return;
      const dx = e.clientX - this.mineDrag.x;
      const dy = e.clientY - this.mineDrag.y;
      this.mineDrag.x = e.clientX;
      this.mineDrag.y = e.clientY;
      if (Math.hypot(e.clientX - this.mineDrag.startX, e.clientY - this.mineDrag.startY) > 7) {
        this.mineDrag.moved = true;
      }
      this.mineScene.lookBy(dx, dy);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!this.mineDrag || e.pointerId !== this.mineDrag.id) return;
      const wasTap = !this.mineDrag.moved;
      this.mineDrag = null;
      if (wasTap && this.mineScene?.active) {
        const hit = this.mineScene.pickAt(e.clientX, e.clientY, canvas.getBoundingClientRect());
        if (hit?.kind === "wall") {
          this.triggerMineBlast(hit.passageId);
        } else if (hit?.kind === "vein") {
          this.strikeMine();
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!this.mineScene?.active) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.exitMine();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) this.strikeMine();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "e") {
        e.preventDefault();
        this.triggerMineBlast();
        return;
      }
      if (k === "w" || e.key === "ArrowUp") this.mineScene.setMoveKey("fwd", true);
      else if (k === "s" || e.key === "ArrowDown") this.mineScene.setMoveKey("back", true);
      else if (k === "a" || e.key === "ArrowLeft") this.mineScene.setMoveKey("left", true);
      else if (k === "d" || e.key === "ArrowRight") this.mineScene.setMoveKey("right", true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!this.mineScene?.active) return;
      const k = e.key.toLowerCase();
      if (k === "w" || e.key === "ArrowUp") this.mineScene.setMoveKey("fwd", false);
      else if (k === "s" || e.key === "ArrowDown") this.mineScene.setMoveKey("back", false);
      else if (k === "a" || e.key === "ArrowLeft") this.mineScene.setMoveKey("left", false);
      else if (k === "d" || e.key === "ArrowRight") this.mineScene.setMoveKey("right", false);
    };

    const stick = this.mineHud?.querySelector(".mine-stick") as HTMLElement | null;
    const knob = stick?.querySelector(".mine-stick-knob") as HTMLElement | null;
    let stickPtr = -1;
    const updateStick = (clientX: number, clientY: number) => {
      if (!stick || !knob || !this.mineScene) return;
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = r.width * 0.36;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
      const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
      knob.style.transform = `translate(${(nx * maxR) / stickSize()}px, ${(ny * maxR) / stickSize()}px)`;
      this.mineScene.setMoveStick(nx, ny);
    };
    const resetStick = () => {
      stickPtr = -1;
      if (knob) knob.style.transform = "translate(0px, 0px)";
      this.mineScene?.setMoveStick(0, 0);
    };
    const onStickDown = (e: PointerEvent) => {
      if (!this.mineScene?.active) return;
      e.stopPropagation();
      stickPtr = e.pointerId;
      try { stick?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      updateStick(e.clientX, e.clientY);
    };
    const onStickMove = (e: PointerEvent) => {
      if (e.pointerId !== stickPtr) return;
      e.stopPropagation();
      updateStick(e.clientX, e.clientY);
    };
    const onStickUp = (e: PointerEvent) => {
      if (e.pointerId !== stickPtr) return;
      e.stopPropagation();
      resetStick();
    };
    const onTouchReveal = () => {
      this.mineHud?.classList.add("touched");
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("touchstart", onTouchReveal, { passive: true, once: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    stick?.addEventListener("pointerdown", onStickDown);
    stick?.addEventListener("pointermove", onStickMove);
    stick?.addEventListener("pointerup", onStickUp);
    stick?.addEventListener("pointercancel", onStickUp);

    this.mineCleanup = () => {
      resetStick();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      stick?.removeEventListener("pointerdown", onStickDown);
      stick?.removeEventListener("pointermove", onStickMove);
      stick?.removeEventListener("pointerup", onStickUp);
      stick?.removeEventListener("pointercancel", onStickUp);
    };
  }

  private ensureMineHud(): HTMLElement {
    if (this.mineHud) return this.mineHud;
    const hud = document.createElement("div");
    hud.id = "mine-hud";
    hud.className = "mine-hud";
    hud.hidden = true;

    const cardsHtml = MINE_MATERIALS.map((m) => `
      <button type="button" class="mine-mat-btn locked" data-mat="${m.id}" aria-pressed="false">
        <span class="mine-mat-swatch" style="background:${m.accent}"></span>
        <span class="mine-mat-name">${m.short} <em class="mine-mat-count"></em></span>
        <span class="mine-mat-reward">Unentdeckt</span>
        <span class="mine-mat-bar"><i style="background:${m.accent}"></i></span>
      </button>`).join("");

    hud.innerHTML = `
      <div class="mine-top">
        <div class="mine-plates">
          <div class="mine-plate"><em>Ort</em><b class="mine-loc">Hauptkammer</b></div>
          <div class="mine-plate"><em>Stollen</em><b class="mine-passages">0/${MINE_PASSAGE_COUNT}</b></div>
          <div class="mine-plate"><em>Stahl</em><b class="mine-steel">0</b></div>
          <div class="mine-plate"><em>Kasse</em><b class="mine-funds">0 €</b></div>
        </div>
        <button type="button" class="mine-exit-btn">Zurück an die Oberfläche</button>
      </div>
      <div class="mine-discover-banner" hidden>
        <strong></strong>
        <span></span>
      </div>
      <div class="mine-blast-banner" hidden>
        <strong>In Deckung!</strong>
        <span class="mine-blast-time">Sprengung in 1,3 s…</span>
      </div>
      <div class="mine-hit" aria-hidden="true"></div>
      <div class="mine-popups" aria-live="polite"></div>
      <div class="mine-bottom-wrap">
        <p class="mine-warn" hidden>Noch keine Erzader entdeckt – lauf zu einer brüchigen Felswand und sprenge einen Gang auf!</p>
        <div class="mine-controls-row">
          <div class="mine-stick" aria-label="Laufen">
            <div class="mine-stick-knob"></div>
          </div>
          <div class="mine-ctx-actions">
            <button type="button" class="mine-blast-btn" hidden>
              <span class="mine-blast-label">Gang aufsprengen</span>
              <span class="mine-blast-meta">Gratis</span>
            </button>
            <button type="button" class="mine-assist-btn" hidden>
              <span class="mine-assist-label">Zuschlagen</span>
              <span class="mine-assist-target">Eisen</span>
              <span class="mine-assist-combo" hidden></span>
              <span class="mine-load"><i></i></span>
            </button>
          </div>
        </div>
        <div class="mine-dock">
          <p class="mine-hint">WASD / Joystick: Laufen · Ziehen: Umschauen · E / Tippen auf Felswand: Aufsprengen · Leertaste: Zuschlagen, wenn der Ring auf dem Punkt sitzt</p>
          <div class="mine-mats">${cardsHtml}</div>
        </div>
      </div>`;

    hud.querySelector(".mine-exit-btn")!.addEventListener("click", () => this.exitMine());
    hud.querySelector(".mine-blast-btn")!.addEventListener("click", () => this.triggerMineBlast());
    hud.querySelector(".mine-assist-btn")!.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.strikeMine();
    });
    hud.querySelectorAll<HTMLButtonElement>(".mine-mat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mat = btn.dataset.mat as MineMaterial | undefined;
        if (mat) this.toggleMineMaterial(mat);
      });
    });

    document.body.append(hud);
    this.mineHud = hud;
    const matBtns = new Map<MineMaterial, { btn: HTMLElement; bar: HTMLElement | null; lastPct: number; lastTargeted: boolean }>();
    hud.querySelectorAll<HTMLElement>(".mine-mat-btn").forEach((btn) => {
      const mat = btn.dataset.mat as MineMaterial | undefined;
      if (mat) {
        matBtns.set(mat, { btn, bar: btn.querySelector(".mine-mat-bar i") as HTMLElement | null, lastPct: -1, lastTargeted: false });
      }
    });
    const blastBanner = hud.querySelector(".mine-blast-banner") as HTMLElement | null;
    const blastBtn = hud.querySelector(".mine-blast-btn") as HTMLButtonElement | null;
    const assistBtn = hud.querySelector(".mine-assist-btn") as HTMLButtonElement | null;
    this.mineHudRefs = {
      loc: hud.querySelector(".mine-loc") as HTMLElement | null,
      passages: hud.querySelector(".mine-passages") as HTMLElement | null,
      steel: hud.querySelector(".mine-steel") as HTMLElement | null,
      funds: hud.querySelector(".mine-funds") as HTMLElement | null,
      blastBanner,
      blastTime: blastBanner?.querySelector(".mine-blast-time") as HTMLElement | null,
      blastBtn,
      blastLabel: blastBtn?.querySelector(".mine-blast-label") as HTMLElement | null,
      blastMeta: blastBtn?.querySelector(".mine-blast-meta") as HTMLElement | null,
      assistBtn,
      assistTarget: assistBtn?.querySelector(".mine-assist-target") as HTMLElement | null,
      assistCombo: assistBtn?.querySelector(".mine-assist-combo") as HTMLElement | null,
      matBtns,
      lastLoc: "",
      lastPassages: "",
      lastSteel: -1,
      lastFunds: -1,
      lastBlastVisible: false,
      lastBlastTime: "",
      lastBlastBtnVisible: false,
      lastBlastBtnId: -2,
      lastBlastCost: -1,
      lastAssistVisible: false,
      lastAssistTarget: "",
      lastCombo: -1,
      load: assistBtn?.querySelector(".mine-load i") as HTMLElement | null,
      lastLoad: -1,
    };
    return hud;
  }

  private syncMineHudButtons(): void {
    const hud = this.mineHud;
    if (!hud || this.mineCell < 0) return;
    const active = mineMaterials(this.city, this.mineCell);
    const discovered = mineDiscoveredMaterials(this.city, this.mineCell);
    hud.querySelectorAll<HTMLButtonElement>(".mine-mat-btn").forEach((btn) => {
      const mat = btn.dataset.mat as MineMaterial;
      const spec = mineMaterialSpec(mat);
      const count = mineVeinCount(this.city, this.mineCell, mat);
      const isDiscovered = count > 0;
      const on = active.includes(mat);
      btn.classList.toggle("locked", !isDiscovered);
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      const countEl = btn.querySelector(".mine-mat-count");
      if (countEl) countEl.textContent = count > 1 ? `×${count}` : "";
      const rewardEl = btn.querySelector(".mine-mat-reward");
      if (rewardEl) rewardEl.textContent = isDiscovered ? spec.rewardLabel : "Unentdeckt";
    });
    const warn = hud.querySelector(".mine-warn") as HTMLElement | null;
    if (warn) {
      if (discovered.length === 0) {
        warn.textContent = "Noch keine Erzader entdeckt – lauf zu einer brüchigen Felswand und sprenge einen Gang auf!";
        warn.hidden = false;
      } else if (active.length === 0) {
        warn.textContent = "Kein Material aktiv – wähle mindestens eine entdeckte Erzader aus!";
        warn.hidden = false;
      } else {
        warn.hidden = true;
      }
    }
  }

  private showMineYieldPopup(text: string, accent: string, assisted: boolean): void {
    const host = this.mineHud?.querySelector(".mine-popups");
    if (!host) return;
    const el = document.createElement("div");
    el.className = assisted ? "mine-popup assisted" : "mine-popup";
    el.style.borderColor = accent;
    el.textContent = text;
    host.append(el);
    window.setTimeout(() => el.remove(), 1450);
  }

  private frameMine(dt: number, time: number): void {
    const mine = this.mineScene!;
    if (this.mineCell < 0 || this.city.zones[this.mineCell] !== Zone.Mine || this.city.levels[this.mineCell] <= 0) {
      this.exitMine();
      return;
    }
    const info = mine.update(dt);
    if (!mine.active) return;
    this.shareMine(dt, time);
    mine.render();
    this.paintMineHud(info);
    this.emitPresence(time, false);
  }

  private paintMineHud(info: MineFrameInfo): void {
    const r = this.mineHudRefs;
    if (!r || this.mineCell < 0) return;

    if (r.loc && r.lastLoc !== info.locationLabel) {
      r.lastLoc = info.locationLabel;
      r.loc.textContent = info.locationLabel;
    }
    const passStr = `${info.blastedCount}/${MINE_PASSAGE_COUNT}`;
    if (r.passages && r.lastPassages !== passStr) {
      r.lastPassages = passStr;
      r.passages.textContent = passStr;
    }
    const steelInt = Math.floor(this.city.steel ?? 0);
    if (r.steel && r.lastSteel !== steelInt) {
      r.lastSteel = steelInt;
      r.steel.textContent = String(steelInt);
    }
    const fundsInt = Math.floor(this.city.funds);
    if (r.funds && r.lastFunds !== fundsInt) {
      r.lastFunds = fundsInt;
      r.funds.textContent = `${fundsInt.toLocaleString("de-DE")} €`;
    }

    for (let i = 0; i < info.veins.length; i += 1) {
      const v = info.veins[i]!;
      const entry = r.matBtns.get(v.id);
      if (!entry) continue;
      const targeted = v.id === info.targetVein;
      if (entry.lastTargeted !== targeted) {
        entry.lastTargeted = targeted;
        entry.btn.classList.toggle("targeted", targeted);
      }
      const pct = Math.round(v.progress * 100);
      if (entry.bar && entry.lastPct !== pct) {
        entry.lastPct = pct;
        entry.bar.style.width = `${pct}%`;
      }
    }

    if (r.blastBanner) {
      const showBlast = !!info.blasting;
      if (r.lastBlastVisible !== showBlast) {
        r.lastBlastVisible = showBlast;
        r.blastBanner.hidden = !showBlast;
      }
      if (info.blasting && r.blastTime) {
        const bText = `${info.blasting.label} · ${info.blasting.remaining.toFixed(1).replace(".", ",")} s`;
        if (r.lastBlastTime !== bText) {
          r.lastBlastTime = bText;
          r.blastTime.textContent = bText;
        }
      }
    }

    this.mineNearbyWallId = info.nearbyWall ? info.nearbyWall.id : -1;
    if (r.blastBtn) {
      const showBtn = !!(info.nearbyWall && !info.blasting);
      if (r.lastBlastBtnVisible !== showBtn) {
        r.lastBlastBtnVisible = showBtn;
        r.blastBtn.hidden = !showBtn;
      }
      if (showBtn && info.nearbyWall) {
        const explore = mineCellExplore(this.city, this.mineCell);
        const cost = mineBlastCost(explore.blasted, info.nearbyWall.id);
        if (r.lastBlastBtnId !== info.nearbyWall.id) {
          r.lastBlastBtnId = info.nearbyWall.id;
          if (r.blastLabel) r.blastLabel.textContent = `${info.nearbyWall.label} aufsprengen`;
        }
        if (r.lastBlastCost !== cost) {
          r.lastBlastCost = cost;
          if (r.blastMeta) r.blastMeta.textContent = cost === 0 ? "Gratis-Startsprengung" : `${cost} € Dynamit`;
        }
      }
    }

    if (r.assistBtn) {
      const strike = info.strike;
      const show = info.discoveredCount > 0 && info.veins.some((vein) => vein.discovered);
      if (r.lastAssistVisible !== show) {
        r.lastAssistVisible = show;
        r.assistBtn.hidden = !show;
      }
      if (show) {
        const text = strike ? (strike.ready ? `${mineMaterialSpec(strike.material).short} (${mineMaterialSpec(strike.material).rewardLabel})` : "Neues Erz kommt …") : "Geh an eine Erzader";
        if (r.assistTarget && r.lastAssistTarget !== text) {
          r.lastAssistTarget = text;
          r.assistTarget.textContent = text;
          r.assistBtn.classList.toggle("away", !strike);
        }
        const streak = strike?.streak ?? 0;
        if (r.assistCombo && r.lastCombo !== streak) {
          r.lastCombo = streak;
          r.assistCombo.hidden = streak < 2;
          r.assistCombo.textContent = `${streak} Volltreffer`;
        }
        const load = strike ? Math.round((1 - strike.left) * 100) : 0;
        if (r.load && r.lastLoad !== load) {
          r.lastLoad = load;
          r.load.style.width = `${load}%`;
        }
      }
    }
  }

  /** The boat the own catch goes to. */
  private catchBoat() {
    return this.seaBoat(this.diveInto) ?? this.seaBoat(this.diveBoat);
  }

  /** Diving along at a friend's boat: the own one that is closest sails there and takes the catch. */
  private callOwnBoat(host: ResearchBoat): number {
    if (host.owner === this.myName()) return -1;
    const far = (boat: ResearchBoat): number => Math.hypot(boat.x - host.x, boat.z - host.z);
    const mine = (this.city.progress?.sea?.boats ?? []).filter((boat) => boat.owner === this.myName() && this.city.tick >= boat.readyAt);
    const own = mine.sort((a, b) => Number(a.hold.length >= HOLD_MAX) - Number(b.hold.length >= HOLD_MAX) || far(a) - far(b))[0];
    if (!own) return -1;
    if (own.divers.length === 0 && far(own) > 16) {
      // Beside it, on whichever side there is water
      for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
        const spot = clampSeaTarget(this.city, host.x + Math.sin(host.heading + turn) * 11, host.z + Math.cos(host.heading + turn) * 11);
        if (spot && !spot.clamped && this.seaOp({ op: "move", boat: own.id, x: spot.x, z: spot.z }, true).ok) break;
      }
    }
    return own.id;
  }

  private startDive(id: number): void {
    const boat = this.seaBoat(id);
    if (!boat) return;
    if (boatDepth(this.city, boat) < 2) {
      this.flash("Zu flach zum Tauchen. Weiter rausfahren.");
      return;
    }
    this.exitSpecialModes({ closePark: true });
    const result = this.seaOp({ op: "dive", boat: id, who: this.myName(), on: true });
    if (!result.ok) return;
    if (!this.dive) this.dive = new DiveScene(this.view.renderer, this.view.gfxLevel().level === "low", nameSign);
    this.diveBoat = id;
    this.diveInto = this.callOwnBoat(boat);
    const into = this.diveInto >= 0 ? { into: this.diveInto } : {};
    this.diveExitNote = "";
    this.diveStreak = 0;
    this.diveStreakUntil = 0;
    this.seaPanel.hide();
    this.hud.hideInspect();
    this.hud.closeOverlays();
    const caughtBefore = fishCaught(this.city);
    let level = harpoonLevel(caughtBefore);
    this.dive.harpoon = HARPOONS[level]!;
    this.dive.open(this.city, boat, {
      onCatch: (species) => {
        const res = this.seaOp({ op: "catch", boat: id, species, ...into }, true);
        const after = this.catchBoat();
        if (res.ok) {
          const now = performance.now();
          this.diveStreak = now < this.diveStreakUntil ? this.diveStreak + 1 : 1;
          this.diveStreakUntil = now + 12000;
          const price = itemPrice(species);
          const name = itemName(species);
          this.noteMilestone(`hat ${name} gefangen`);
          this.showDiveCatchPop(name, price, this.diveStreak);
          if (this.diveStreak >= 3 || price >= 130) playSfx("achievement");
          this.diveToast(`${name} · +${price} € ${this.diveInto >= 0 ? "in deinem Boot" : "im Laderaum"} (${after?.hold.length ?? 0}/${HOLD_MAX})`);
          const now2 = harpoonLevel(fishCaught(this.city));
          if (now2 > level) {
            level = now2;
            const better = HARPOONS[level]!;
            this.dive!.harpoon = better;
            this.diveToast(`Neue Harpune: ${better.name}! ${better.gain}`);
            this.diveToastUntil = performance.now() + 5200;
            this.noteMilestone(`hat jetzt die ${better.name}`);
            playSfx("achievement");
          }
        } else {
          this.diveToast(REASONS[res.reason ?? ""] ?? "Daneben.");
        }
        return res.ok;
      },
      onFind: (findId) => {
        const spot = seaSpots(this.city).treasure.find((entry) => entry.id === findId);
        const res = this.seaOp({ op: "find", boat: id, id: findId, ...into }, true);
        if (res.ok && spot) this.noteMilestone(`hat ${itemName(spot.kind)} geborgen`);
        if (res.ok && spot) this.diveToast(`${itemName(spot.kind)} geborgen · ${itemPrice(spot.kind).toLocaleString("de-DE")} €`);
        else this.diveToast(REASONS[res.reason ?? ""] ?? "Das geht gerade nicht.");
        return res.ok;
      },
      onShark: (phase) => {
        const banner = this.diveHud?.querySelector(".dive-shark") as HTMLElement | null;
        if (phase === "warn") {
          if (banner) banner.hidden = false;
          playSfx("event");
        } else if (phase === "gone") {
          if (banner) banner.hidden = true;
          this.diveToast("Der Hai verliert das Interesse.");
        } else {
          if (banner) banner.hidden = true;
          this.diveExitNote = "Der Hai hat dich verscheucht. Du bist zurück an Bord, dein Fang ist sicher.";
          this.diveWalk.exit();
        }
      },
      onMonster: (event, detail) => {
        const banner = this.diveHud?.querySelector(".dive-monster") as HTMLElement | null;
        const pips = (hp: number) => "●".repeat(Math.max(0, hp)) + "○".repeat(Math.max(0, 3 - hp));
        if (event === "appear") {
          if (banner) {
            banner.innerHTML = `<b>Seeungeheuer [${pips(detail?.hpLeft ?? 3)}]</b> Mit der Harpune vertreiben oder ausweichen!`;
            banner.hidden = false;
          }
          playSfx("monsterRumble");
        } else if (event === "telegraph") {
          playSfx("monsterRumble");
        } else if (event === "hit") {
          playSfx("monsterHit");
          this.pulseDiveReticleHit();
          const left = detail?.hpLeft ?? 1;
          if (banner) {
            banner.innerHTML = `<b>Seeungeheuer [${pips(left)}]</b> Noch ${left}× treffen!`;
            banner.hidden = false;
          }
          this.diveToast(`Treffer! Noch ${left}× mit der Harpune!`);
        } else if (event === "flee") {
          if (banner) banner.hidden = true;
          playSfx("monsterFlee");
          // Once per monster, however many divers fought it
          if (detail?.mine) this.seaOp({ op: "bounty", boat: id }, true);
          this.diveToast(`Seeungeheuer vertrieben! +${MONSTER_BOUNTY} € Prämie`);
        } else if (event === "hurt") {
          playSfx("monsterBite");
          if (banner) {
            banner.innerHTML = "<b>Angeschlagen!</b> Wehre dich oder tauche sofort auf!";
            banner.hidden = false;
          }
          this.diveToast("Angeschlagen! Wehre dich oder tauche sofort auf!");
        } else if (event === "emergency") {
          playSfx("monsterBite");
          if (banner) banner.hidden = true;
          this.diveExitNote = "Notaufstieg! Das Seeungeheuer hat dich zurück ans Boot gejagt.";
          this.diveWalk.exit();
        } else if (event === "retreat") {
          if (banner) banner.hidden = true;
          this.diveToast("Das Seeungeheuer zieht sich in die Tiefe zurück.");
        }
      },
      say: (text) => this.diveToast(text),
      sound: (cue) => {
        if (cue === "hit") this.pulseDiveReticleHit();
        playSfx(({ shot: "harpoon", hit: "cash", find: "achievement", hook: "monsterHit", reel: "click", snap: "whoosh", wash: "splash" } as const)[cue]);
      },
    }, this.view.surfWaves.sims, this.playerId);
    this.diveExposure = this.view.renderer.toneMappingExposure;
    this.view.renderer.toneMappingExposure = 1.0;
    document.body.dataset.dive = "on";
    this.ensureDiveHud().hidden = false;
    // One on each side of the boat, then further along it
    const place = (this.seaBoat(id)?.divers ?? []).filter((name) => name !== this.myName()).length;
    const side = boat.heading + Math.PI / 2 + (place % 2) * Math.PI + (place > 1 ? 0.6 : 0);
    const sx = boat.x + Math.sin(side) * 2.6;
    const sz = boat.z + Math.cos(side) * 2.6;
    this.diveWalk.enter(sx, sz, side + Math.PI);
    this.diveWalk.y = -1.4;
    this.diveWalk.pitch = -0.3;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.diveWalk.say(coarse ? "Links schwimmen · rechts umsehen · Tippen schießt · ▲▼ auf und ab" : "WASD schwimmen · Maus umsehen · Klick schießt · Leertaste/C auf und ab · Esc taucht auf");
    this.diveToast(this.diveInto >= 0 ? "Dein Boot kommt dazu, dein Fang landet bei dir an Bord." : boat.owner !== this.myName() ? `Dein Fang kommt ins Boot von ${boat.owner}.` : this.dive.hasReef ? "Hier ist ein Surfriff! Dort liegen Perlen, und die Wellen brechen über dir." : "Fische mit der Harpune fangen, Glitzern am Grund einsammeln.");
    setAudioMode("dive");
    playSfx("splash");
  }

  private pulseDiveReticleHit(): void {
    const reload = this.diveHud?.querySelector(".dive-reload") as HTMLElement | null;
    if (!reload) return;
    reload.classList.remove("hit");
    void reload.offsetWidth;
    reload.classList.add("hit");
  }

  private endDive(): void {
    if (!this.dive?.active) return;
    const id = this.diveBoat;
    this.seaOp({ op: "dive", boat: id, who: this.myName(), on: false }, true);
    if (this.mode === "multi") this.socket?.emit("dive", { gone: true });
    this.dive.close();
    if (this.diveWalk.active) this.diveWalk.exit();
    this.diveBoat = -1;
    const own = this.diveInto;
    this.diveInto = -1;
    delete document.body.dataset.dive;
    setAudioMode("normal");
    if (this.diveHud) {
      this.diveHud.hidden = true;
      this.diveHud.classList.remove("shark", "monster");
      this.diveHud.style.setProperty("--dive-hit-flash", "0");
      (this.diveHud.querySelector(".dive-shark") as HTMLElement).hidden = true;
      const mb = this.diveHud.querySelector(".dive-monster") as HTMLElement | null;
      if (mb) mb.hidden = true;
      this.paintDiveAttack(this.diveHud, null);
    }
    this.view.renderer.toneMappingExposure = this.diveExposure;
    const boat = this.seaBoat(own) ?? this.seaBoat(id);
    if (boat) {
      this.camera.lookAt(boat.x, boat.z);
      this.seaPanel.show(boat.id);
      const value = boat.hold.reduce((sum, item) => sum + itemPrice(item), 0);
      this.flash(this.diveExitNote || (boat.hold.length ? `Aufgetaucht. An Bord: ${boat.hold.length} Stück für ${value.toLocaleString("de-DE")} €. Am Hafen verkaufen.` : "Aufgetaucht."));
    }
    this.diveExitNote = "";
    this.resize();
  }

  private diveShoot(clientX: number, clientY: number): void {
    if (!this.dive) return;
    const boat = this.catchBoat();
    if (boat && boat.hold.length >= HOLD_MAX && !this.dive.isMonsterActive()) {
      this.diveToast("Laderaum voll. Auftauchen und am Hafen verkaufen.");
      return;
    }
    this.dive.shoot(clientX, clientY, this.canvas.getBoundingClientRect());
  }

  private ensureDiveHud(): HTMLElement {
    if (this.diveHud) return this.diveHud;
    const hud = document.createElement("div");
    hud.id = "dive-hud";
    hud.className = "dive-hud";
    hud.hidden = true;
    hud.innerHTML = `
      <i class="dive-vignette" aria-hidden="true"></i>
      <i class="dive-hit-flash" aria-hidden="true"></i>
      <div class="dive-attack" role="alert" hidden><i class="dive-teeth up"></i><i class="dive-teeth down"></i>
        <div class="dive-dodge"><i class="dive-from" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 21 20 12 15.5 3 20Z"/></svg></i><b></b></div></div>
      <div class="dive-plates">
        <div class="dive-plate"><em>Tiefe</em><b class="dive-depth">0 m</b></div>
        <div class="dive-plate"><em>Laderaum</em><b class="dive-hold">0/${HOLD_MAX}</b></div>
        <div class="dive-plate dive-boat"><i class="dive-arrow" aria-hidden="true">▲</i><b class="dive-boat-d">Boot</b></div>
      </div>
      <div class="dive-mates"></div>
      <div class="dive-reload" aria-hidden="true"><i></i></div>
      <div class="dive-lock" aria-hidden="true" hidden></div>
      <div class="dive-fight" hidden><b></b><i class="dive-fight-bar"><u></u></i><span></span></div>
      <div class="dive-catch-pop" aria-hidden="true"></div>
      <p class="dive-toast" role="status"></p>
      <p class="dive-shark" role="alert" hidden><b>Hai!</b> Schwimm zurück zum Boot oder tauch auf.</p>
      <p class="dive-monster" role="alert" hidden><b>Seeungeheuer im Wasser!</b> Mit der Harpune vertreiben oder ausweichen!</p>`;
    document.body.append(hud);
    this.diveHud = hud;
    this.diveHudRefs = {
      depth: hud.querySelector(".dive-depth") as HTMLElement,
      hold: hud.querySelector(".dive-hold") as HTMLElement,
      boatDist: hud.querySelector(".dive-boat-d") as HTMLElement,
      arrow: hud.querySelector(".dive-arrow") as HTMLElement,
      reload: hud.querySelector(".dive-reload") as HTMLElement,
      lock: hud.querySelector(".dive-lock") as HTMLElement | null,
      toast: hud.querySelector(".dive-toast") as HTMLElement,
      lastArrow: "",
      lastReloadVar: "",
      lastHitFlash: "",
      lastDepthVar: "",
      lastLockText: "",
      lastLockVisible: false,
      lastLockMonster: false,
      lastShark: false,
      lastMonster: false,
      lastReady: false,
      lastLocked: false,
      lastMonsterLock: false,
    };
    return hud;
  }

  /** Teeth close in from the edges while the monster winds up, an arrow says where it comes from. */
  private paintDiveAttack(hud: HTMLElement, attack: DiveInfo["attack"]): void {
    const el = hud.querySelector(".dive-attack") as HTMLElement;
    if (el.hidden !== !attack) el.hidden = !attack;
    if (!attack) return;
    const word = attack.friend ? `Es greift ${attack.friend} an!` : attack.lunge ? "Ausweichen!" : "Es greift an!";
    const label = el.querySelector("b")!;
    if (label.textContent !== word) label.textContent = word;
    el.classList.toggle("lunge", attack.lunge);
    el.classList.toggle("other", !!attack.friend);
    el.style.setProperty("--bite", attack.charge.toFixed(2));
    el.style.setProperty("--from", `${attack.angle.toFixed(2)}rad`);
  }

  private diveToast(text: string): void {
    const el = this.diveHud?.querySelector(".dive-toast") as HTMLElement | null;
    if (!el) return;
    el.textContent = text;
    el.classList.add("on");
    this.diveToastUntil = performance.now() + 2600;
  }

  private showDiveCatchPop(name: string, price: number, streak: number): void {
    const el = this.diveHud?.querySelector(".dive-catch-pop") as HTMLElement | null;
    if (!el) return;
    const bonus = streak >= 2 ? ` · ${streak}× Serie` : "";
    el.textContent = `+${name} · ${price} €${bonus}`;
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    if (this.diveCatchPopTimer) window.clearTimeout(this.diveCatchPopTimer);
    this.diveCatchPopTimer = window.setTimeout(() => el.classList.remove("show"), 1650);
  }

  private diveSentAt = 0;

  private receiveDive(payload: unknown): void {
    const message = cleanDiveMessage(payload);
    const { playerId: id, name } = (payload ?? {}) as { playerId?: unknown; name?: unknown };
    if (!message || typeof id !== "string" || !id || id === this.playerId || !this.dive?.active) return;
    if (message.gone) {
      this.dive.dropFriend(id);
      return;
    }
    const look = this.lookOf(id) ?? defaultAvatarForSeed(id);
    this.dive.receive(id, typeof name === "string" && name ? name : "Mitspieler", message, avatarSkinNumber(look), avatarShirtNum(look));
  }

  private frameDive(dt: number, time: number): void {
    const dive = this.dive!;
    this.diveWalk.update(dt);
    const info = dive.update(dt, this.city);
    if (!dive.active) return;
    // The waves above drag the diver along
    if (info.push.x !== 0 || info.push.z !== 0) {
      const nx = this.diveWalk.x + info.push.x * dt;
      const nz = this.diveWalk.z + info.push.z * dt;
      if (!this.diveBlocked(nx, nz)) {
        this.diveWalk.x = nx;
        this.diveWalk.z = nz;
      }
    }
    if (this.mode === "multi" && this.socket?.connected && time - this.diveSentAt > 95 && this.peers.some((player) => !this.isSelfPlayer(player.id) && (player.doing ?? "").startsWith("Taucht"))) {
      this.diveSentAt = time;
      this.socket.emit("dive", dive.message());
    }
    dive.render();
    this.paintDiveHud(info);
    this.emitFigure(time);
    this.emitPresence(time, false);
    if (!this.seaBoat(this.diveBoat)) {
      this.diveExitNote = "Das Boot ist weg. Zurück an Land.";
      this.diveWalk.exit();
    }
  }

  private matesKey = "";

  /** Friends in the water around: name, which way, how far, above or below. */
  private paintDiveMates(hud: HTMLElement): void {
    const { x, y, z, yaw } = this.diveWalk;
    const mates = this.view.peerFigures.near(x, z, 150).map((mate) => {
      const dx = mate.x - x;
      const dz = mate.z - z;
      const far = Math.round(Math.hypot(dx, dz, mate.y - y));
      const angle = yaw - Math.atan2(-dx, -dz);
      const step = Math.round(angle / 0.12) * 0.12;
      return { far, step, text: `${mate.name} ${far < 3 ? "ist bei dir" : `${far} m`}`, height: mate.y - y > 4 ? "weiter oben" : mate.y - y < -4 ? "weiter unten" : "" };
    }).sort((a, b) => a.far - b.far).slice(0, 3);
    const key = mates.map((mate) => `${mate.text}|${mate.step.toFixed(2)}|${mate.height}`).join();
    if (key === this.matesKey) return;
    this.matesKey = key;
    hud.querySelector(".dive-mates")!.replaceChildren(...mates.map((mate) => {
      const row = document.createElement("div");
      const arrow = document.createElement("i");
      arrow.textContent = "▲";
      arrow.setAttribute("aria-hidden", "true");
      arrow.style.transform = `rotate(${mate.step.toFixed(2)}rad)`;
      const name = document.createElement("b");
      name.textContent = mate.text;
      row.append(arrow, name);
      if (mate.height) {
        const height = document.createElement("span");
        height.textContent = mate.height;
        row.append(height);
      }
      return row;
    }));
  }

  private paintDiveHud(info: DiveInfo): void {
    const hud = this.diveHud;
    const r = this.diveHudRefs;
    if (!hud || !r) return;
    const depthText = `${info.depth.toFixed(1).replace(".", ",")} m`;
    if (r.depth.textContent !== depthText) r.depth.textContent = depthText;
    const boat = this.catchBoat();
    const holdText = `${boat?.hold.length ?? 0}/${HOLD_MAX}`;
    if (r.hold.textContent !== holdText) r.hold.textContent = holdText;
    const boatText = info.boatDist < 4 ? "Boot hier" : `Boot ${Math.round(info.boatDist)} m`;
    if (r.boatDist.textContent !== boatText) r.boatDist.textContent = boatText;
    this.paintDiveMates(hud);

    const arrowTf = `rotate(${info.boatAngle.toFixed(2)}rad)`;
    if (r.lastArrow !== arrowTf) {
      r.lastArrow = arrowTf;
      r.arrow.style.transform = arrowTf;
    }

    const ready = info.reload <= 0;
    const locked = !!info.aimTarget && ready;
    const monsterLock = info.aimTarget?.kind === "monster";
    if (r.lastReady !== ready) { r.lastReady = ready; r.reload.classList.toggle("ready", ready); }
    if (r.lastLocked !== locked) { r.lastLocked = locked; r.reload.classList.toggle("locked", locked); }
    if (r.lastMonsterLock !== monsterLock) { r.lastMonsterLock = monsterLock; r.reload.classList.toggle("monster-lock", monsterLock); }
    const reloadVar = (1 - info.reloadFrac).toFixed(3);
    if (r.lastReloadVar !== reloadVar) {
      r.lastReloadVar = reloadVar;
      r.reload.style.setProperty("--dive-reload", reloadVar);
    }

    const fightEl = hud.querySelector(".dive-fight") as HTMLElement;
    fightEl.hidden = !info.fight;
    if (info.fight) {
      const f = info.fight;
      fightEl.classList.toggle("burst", f.burst);
      fightEl.style.setProperty("--p", f.progress.toFixed(3));
      fightEl.style.setProperty("--t", f.tension.toFixed(3));
      const head = fightEl.firstElementChild as HTMLElement;
      if (head.textContent !== f.name) head.textContent = f.name;
      const tip = f.burst ? "Er zieht! Nicht ziehen" : "Tippen: einholen";
      const tipEl = fightEl.lastElementChild as HTMLElement;
      if (tipEl.textContent !== tip) tipEl.textContent = tip;
    }

    if (r.lock) {
      const showLock = !!info.aimTarget;
      if (r.lastLockVisible !== showLock) {
        r.lastLockVisible = showLock;
        r.lock.hidden = !showLock;
      }
      if (info.aimTarget) {
        const label =
          info.aimTarget.kind === "monster"
            ? "Seeungeheuer im Visier"
            : `${info.aimTarget.name} · ${info.aimTarget.price} €${info.aimTarget.rare ? " · Groß" : ""}`;
        if (r.lastLockText !== label) {
          r.lastLockText = label;
          r.lock.textContent = label;
        }
        const isMon = info.aimTarget.kind === "monster";
        if (r.lastLockMonster !== isMon) {
          r.lastLockMonster = isMon;
          r.lock.classList.toggle("monster", isMon);
        }
      }
    }

    const monsterDanger = info.monster === "stalk" || info.monster === "telegraph" || info.monster === "lunge";
    const sharkDanger = info.shark !== "none" || monsterDanger;
    if (r.lastShark !== sharkDanger) { r.lastShark = sharkDanger; hud.classList.toggle("shark", sharkDanger); }
    if (r.lastMonster !== monsterDanger) { r.lastMonster = monsterDanger; hud.classList.toggle("monster", monsterDanger); }

    const hitVar = info.hitFlash.toFixed(3);
    if (r.lastHitFlash !== hitVar) {
      r.lastHitFlash = hitVar;
      hud.style.setProperty("--dive-hit-flash", hitVar);
    }
    const depthVar = Math.min(1, info.depth / 18).toFixed(2);
    if (r.lastDepthVar !== depthVar) {
      r.lastDepthVar = depthVar;
      hud.style.setProperty("--dive-depth", depthVar);
    }

    this.paintDiveAttack(hud, info.attack);

    if (performance.now() > this.diveToastUntil) {
      if (info.nearTreasure) {
        const msg = info.nearTreasure === "perle" ? "Eine Riesenmuschel! Hinschwimmen und die Perle holen." : info.nearTreasure === "longboard" ? "Da steckt ein altes Surfbrett im Riff!" : "Da glitzert etwas am Grund. Hinschwimmen zum Aufheben.";
        if (r.toast.textContent !== msg) r.toast.textContent = msg;
        r.toast.classList.add("on");
      } else {
        r.toast.classList.remove("on");
      }
    }
  }

  private attachSeaE2e(): void {
    const self = this;
    (window as unknown as { __citylineSea: unknown }).__citylineSea = {
      state() {
        const sea = self.city.progress?.sea;
        const h = [...self.city.services].findIndex((kind) => kind === ServiceKind.Harbor);
        return { reason: h >= 0 ? boatBlockReason(self.city, h) : "no harbor", hasProgress: !!self.city.progress, funds: self.city.funds, tick: self.city.tick, boats: sea?.boats.map((b) => ({ ...b, path: [...b.path], hold: [...b.hold] })) ?? [], book: { ...(sea?.book ?? {}) }, earned: sea?.earned ?? 0, taken: { ...(sea?.taken ?? {}) }, selected: self.seaPanel.selected, diving: !!self.dive?.active };
      },
      harbor(): number {
        return [...self.city.services].findIndex((kind) => kind === ServiceKind.Harbor);
      },
      build(harbor: number) {
        self.buildBoat(harbor);
      },
      select(id: number) {
        self.seaPanel.show(id);
      },
      move(id: number, x: number, z: number) {
        return self.seaOp({ op: "move", boat: id, x, z }).ok;
      },
      screen(x: number, z: number) {
        const v = new THREE.Vector3(x, -0.2, z).project(self.camera.camera);
        const rect = self.canvas.getBoundingClientRect();
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
      },
      /** A water point roughly dist units from a boat, preferring deeper water. */
      waterNear(id: number, dist: number) {
        const boat = self.seaBoat(id);
        if (!boat) return null;
        let best: { x: number; z: number; s: number } | null = null;
        const shore = seaSpots(self.city).shore;
        for (let k = 0; k < 32; k += 1) {
          const a = (k / 32) * Math.PI * 2;
          const x = boat.x + Math.cos(a) * dist;
          const z = boat.z + Math.sin(a) * dist;
          const cell = waterCellAt(self.city, x, z);
          if (cell < 0) continue;
          const s = shore[cell] ?? 0;
          if (!best || s > best.s) best = { x, z, s };
        }
        return best;
      },
      dive(id: number) {
        self.startDive(id);
      },
      pose(x: number, y: number, z: number, yaw: number, pitch: number) {
        const w = self.diveWalk;
        w.x = x;
        w.y = y;
        w.z = z;
        w.yaw = yaw;
        w.pitch = pitch;
      },
      walk() {
        const w = self.diveWalk;
        return { x: w.x, y: w.y, z: w.z, yaw: w.yaw, pitch: w.pitch };
      },
      debug() {
        return self.dive?.debug() ?? null;
      },
      shark() {
        self.dive?.forceShark();
      },
      forceMonster() {
        self.dive?.forceMonster();
      },
      diveCompany() {
        return self.dive?.company() ?? null;
      },
      shoot(x: number, y: number) {
        self.diveShoot(x, y);
      },
      surface() {
        self.diveWalk.exit();
      },
      sell(id: number) {
        self.sellBoat(id);
      },
      sonar(id: number) {
        return self.sonar(id);
      },
      book() {
        self.seaPanel.bookOpen = true;
      },
      spots() {
        const s = seaSpots(self.city);
        return { fish: s.fish, treasure: s.treasure, wrecks: s.wrecks };
      },
      lookAt(x: number, z: number) {
        self.camera.lookAt(x, z);
      },
    };
  }


  private readonly tfDirty = new Set<number>();

  /** Several brush strokes in one picture redraw the ground only once. */
  private dirtyGround(chunks: readonly number[]): void {
    if (this.tfDirty.size === 0) {
      requestAnimationFrame(() => {
        const all = [...this.tfDirty];
        this.tfDirty.clear();
        this.view.rebuildTerrainChunks(this.city, all);
      });
    }
    for (const chunk of chunks) this.tfDirty.add(chunk);
  }

  private applyLocal(command: Command, quiet = false): ReturnType<typeof applyCommand> {
    if (this.guest && !guestMay(command)) {
      if (!quiet) this.flash(REASONS.guest!);
      return { ok: false, reason: "guest", spent: 0, applied: [], rejected: [] };
    }
    const result = applyCommand(this.city, command);
    if (result.applied.length > 0) {
      if (command.type !== "terraform" && command.type !== "look") refreshUtilities(this.city);
      if (command.type === "terraform" && command.mode !== "clear" && command.mode !== "grow") {
        this.dirtyGround(result.applied);
      }
      if (command.type === "fill") this.wheel.hide();
      if (command.type === "bulldoze" || command.type === "strip") this.view.noteDemolished(result.applied);
      else if (command.type === "build" || command.type === "road" || command.type === "dirt" || command.type === "avenue" || command.type === "zone" || command.type === "service" || command.type === "line" || command.type === "pipe" || (command.type === "home" && command.home.cell >= 0)) {
        this.view.noteBuilt(result.applied);
      }
    }
    if (command.type === "terraform" && this.tfDragging) {
      if (this.mode === "multi") this.socket?.emit("command", { id: crypto.randomUUID(), command });
      return result;
    }
    // 0.138.1: say why a fresh street lamp stays dark instead of leaving the player guessing.
    const darkLamp = command.type === "service" && command.kind === ServiceKind.Lamp && result.applied.length > 0 && !lampHasPower(this.city, command.index);
    // Den Stadt-Stand nur einmal berechnen und an Worker und Anzeige weitergeben.
    const meta = buildMeta(this.city);
    if (this.mode === "single") this.rememberWorker(true, meta);
    this.publish(meta);
    if (this.mode === "multi") this.socket?.emit("command", { id: crypto.randomUUID(), command });
    if (result.ok && result.applied.length > 0 && command.type === "service" && command.kind !== ServiceKind.Lamp && command.kind !== ServiceKind.TierparkPart && command.kind !== ServiceKind.AirportPart) {
      const name = serviceInfo(command.kind)?.name;
      if (name) this.noteMilestone(`hat ${name} gebaut`);
    }
    if (!result.ok && !quiet) this.flash(REASONS[result.reason ?? "rejected"] ?? "Das geht so nicht.");
    else if (darkLamp) this.flash("Laterne steht, bleibt aber dunkel: Ihr fehlt Strom. Neben ein versorgtes Haus oder an eine Leitung stellen.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.Logistics) this.flash("Spedition gebaut! Tippe sie an und stelle Fahrer ein, damit LKWs losfahren.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.SkiLift) this.flash("Lift gebaut! Tippe ihn an: losfahren oder die Piste formen.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.Seaworld) this.flash("Meereswelt gebaut! Behalte Fische vom Tauchen, dann schwimmen sie hier.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.Skatepark) {
      this.flash("Skatepark gebaut! Am gelben Pfeil ziehen macht ihn größer.");
      const cell = command.index;
      if (!this.walk.active) window.setTimeout(() => {
        if (this.city.services[cell] === ServiceKind.Skatepark && !this.skateBuilder.active) this.buildSkatepark(cell);
      }, 350);
    }
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.Supermarket) this.flash("Supermarkt gebaut! Tippe ihn an, um den Lebensmittelpreis einzustellen.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.GasStation) this.flash("Tankstelle gebaut! Tippe sie an, um den Spritpreis einzustellen.");
    else if (result.ok && command.type === "service" && command.kind === ServiceKind.Construction) this.flash("Baufirma gebaut! Tippe sie an und stell Bauarbeiter ein für Haus-Upgrades.");
    else if (result.ok && command.type === "houseUpgrade") this.flash(`${HOUSE_UPGRADES[command.upgrade].name} wird gebaut — Bauarbeiter sind vor Ort!`);
    return result;
  }
}

const FUN_KEY = "cityline-fun";
/** The terrain brushes as the build menu calls them. */
const BRUSH_NAMES: Record<TerrainBrushMode, string> = { raise: "Erde anheben", peak: "Bergspitze", ridge: "Berggrat", terrace: "Terrassen", smooth: "Gelände glätten", lower: "Erde graben", flatten: "Gelände planieren", waterpit: "Wassergrube", paint: "Boden malen", clear: "Roden", grow: "Bewachsen lassen" };
const BRUSH_SIZES: readonly (readonly [TerrainBrushSize, string])[] = [["small", "Klein"], ["medium", "Mittel"], ["large", "Groß"], ["mountain", "Berg"], ["giant", "Riesig"]];
const SOILS: readonly (readonly [TerrainMaterialId, string])[] = [[1, "Gras"], [2, "Erde"], [3, "Sand"], [4, "Fels"]];
const MAP_END = "Hier endet die Karte. Bis zu ihrem Rand kannst du überall Land aufschütten.";
const MARK_SPORTS: Record<string, string> = { skate: "Skate", snow: "Schnee", wake: "Wakeboard", surf: "Surfen", bike: "Pitbike", water: "Wasser", bmx: "BMX", drive: "Auto" };

const OVERLAY_KEY = "cityline.overlays";
const ROOM_KEY = "cityline.lastRoom";

type OverlayFlags = { zones: boolean; power: boolean; water: boolean; mood: boolean; services: boolean; logistics: boolean; contour: boolean; wind: boolean; surf: boolean; traffic: boolean };

function loadOverlays(): OverlayFlags {
  try {
    const raw = localStorage.getItem(OVERLAY_KEY);
    if (!raw) return { zones: true, power: false, water: false, mood: false, services: false, logistics: false, contour: false, wind: false, surf: false, traffic: false };
    const parsed = JSON.parse(raw) as Partial<OverlayFlags>;
    return {
      zones: parsed.zones !== false,
      power: !!parsed.power,
      water: !!parsed.water,
      mood: !!parsed.mood,
      services: !!parsed.services,
      logistics: !!parsed.logistics,
      contour: !!parsed.contour,
      wind: !!parsed.wind,
      surf: !!parsed.surf,
      traffic: !!parsed.traffic,
    };
  } catch {
    return { zones: true, power: false, water: false, mood: false, services: false, logistics: false, contour: false, wind: false, surf: false, traffic: false };
  }
}

function saveOverlays(overlays: OverlayFlags): void {
  try {
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlays));
  } catch {
    /* ignore quota */
  }
}

function saveLastRoomName(value: string): void {
  const clean = value.trim().slice(0, 24);
  if (!clean) return;
  try {
    localStorage.setItem(ROOM_KEY, clean);
  } catch {
    /* ignore quota */
  }
}

function tradeEffect(deal: (typeof TRADE)[number]): string {
  if (deal.food && deal.food > 0) return `+${deal.food} Nahrung`;
  if (deal.food && deal.food < 0) return `${deal.food} Nahrung`;
  if (deal.requires === "commercial") return "aus dem Gewerbe";
  if (deal.requires === "industrial") return "aus der Industrie";
  return deal.blurb;
}
