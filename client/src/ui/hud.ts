import { allNews, showNews } from "./news.ts";
import { latest } from "./newsList.ts";
import { SEASON_INFO, type SeasonPlan } from "../../../shared/src/season.ts";
import type { PowerBreakdown, SkateKind, WakeStreetKind } from "../../../shared/src/index.ts";
import { viewClimate, viewSeason } from "../game/devPrefs.ts";
import { devTap, openDevMenu } from "./devMenu.ts";
import { closeSurfReport, renderSurfReport } from "./surfReport.ts";
import { liftStylePanel, type LiftStyleView } from "./liftStylePanel.ts";
import { liftLightPanel, type LiftLightView } from "./liftLightPanel.ts";
import { funparkPanel, type FunparkView } from "./funparkPanel.ts";
import { BASE_URL } from "../base.ts";
import { PLANE_SPECS, type PlaneKind } from "../walk/planeFlight.ts";
import { currentStyle, isGfxStyle, setStyle } from "../render/styleFx.ts";
import {
  cityTitle,
  currentGoal,
  formatClock,
  GOALS,
  type GoalStep,
  RANKS,
  rankFor,
  LEVELS,

  type ChatMessage,
  type GoalProgress,
  type LevelStatus,
  type MapGenOptions,
  type SimMeta,
  LEANING_INFO,
  POLITICAL_LEANING_ORDER,
  PRICE_TIERS,
  PRICE_TIER_ORDER,
  type CityDemandItem,
  type HouseUpgradeId,
  type PoliticalLeaning,
  type PriceTier,
  type SnowCannonMode,
  type FunparkTune,
  ROOM_MAX_PLAYERS,
  SHOW_TOWNS,
  readyTown,
  showTownCode,
  biomePreset,
  type ShowTown,
  MORE_RUNS,
} from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";
import { mountIslandMaker } from "./islandMaker.ts";
import { mountBuildMenu } from "./buildMenu.ts";
import { cityFlags, mountWerte } from "./werte.ts";
import { cargoIcon, upgradeIcon } from "./icons.ts";
import type { PatchNote } from "./changelog.ts";
import { mountTestChecklist } from "./testChecklist.ts";
import { isCompactHud, mountHudLayout, onCompactHudChange } from "./layout.ts";
import { renderAvatarPortrait } from "../render/avatarBuilder.ts";
import { startLoadingTicker } from "./loadingTips.ts";
import { wireActionButton } from "./actionButton.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "./avatarConfig.ts";
import { AvatarEditor } from "./avatarEditor.ts";
import { playAvatarEntrance } from "./avatarEntrance.ts";
import { cityThumb } from "./cityThumb.ts";
import { cityStatTiers, SVG_STAT_CLOCK, SVG_STAT_COIN, SVG_STAT_PEOPLE } from "./cityStats.ts";
import type { CloudStatus } from "../game/cloudProfile.ts";
import { lastPlayedText } from "./lastPlayed.ts";
import type { LastPlayed, OpenProfile } from "../../../shared/src/index.ts";
import { SKI_TREATS, type SkiTreat } from "../walk/snowboardRide.ts";
import { SNOW_KITS } from "../../../shared/src/snowKits.ts";
import { buildAsks, setBuildAsks } from "./buildConfirmBar.ts";
import { kitIndex, myKit, pickKit, pickSort, rideText } from "../walk/snowKit.ts";
import { cleanProfileName, isProfile, openProfileStats, MAX_PROFILES, profileAvatar, profileInitial, profileLevelBadgeFromStats, profileStats, type LevelBadgeTier, type PlayerProfile, type ProfileStats } from "./profiles.ts";
import { REACTIONS } from "./coopFx.ts";

export type HomeAct = "enter" | "move" | "remove";
export type ToolId =
  | "inspect"
  | "road"
  | "dirt"
  | "avenue"
  | "fill"
  | "flatten"
  | "raise"
  | "tf_raise"
  | "tf_lower"
  | "tf_flatten"
  | "tf_waterpit"
  | "tf_paint"
  | "cottage"
  | "apartments"
  | "tower"
  | "shop"
  | "office"
  | "mall"
  | "workshop"
  | "factory"
  | "plant"
  | "farm"
  | "mine"
  | "lumber"
  | "line"
  | "pipe"
  | "train"
  | "power"
  | "windmill"
  | "solarpark"
  | "waveplant"
  | "hydroplant"
  | "coalplant"
  | "battery"
  | "water"
  | "school"
  | "clinic"
  | "police"
  | "fire"
  | "park"
  | "university"
  | "airport"
  | "harbor"
  | "lamp"
  | "own_bungalow"
  | "own_strand"
  | "own_berg"
  | "own_stadt"
  | "own_villa"
  | "wheel"
  | "cityhall"
  | "tvtower"
  | "tierpark"
  | "tourism"
  | "parking"
  | "logistics"
  | "construction"
  | "supermarket"
  | "gasstation"
  | "ski_lift"
  | "ski_lodge"
  | "ski_rental"
  | "tackle_shop"
  | "hunting_stand"
  | "butcher"
  | "dike"
  | "lightning_rod"
  | "snow_cannon"
  | "fp_kicker"
  | "fp_rail"
  | "fp_box"
  | "fp_pipe"
  | "skatepark"
  | `skate_${SkateKind}`
  | `reef_${number}`
  | "wake_route"
  | "wake_custom_rail"
  | `fence_${string}`
  | WakeStreetKind
  | "seaworld"
  | "pier"
  | "deco_allotment"
  | "deco_picnic"
  | "deco_playground"
  | "deco_orchard"
  | "deco_pitch"
  | "deco_pingpong"
  | "bulldoze";

export interface RoomCard {
  code: string;
  name?: string;
  players: number;
  population: number;
  funds: number;
  level?: number | null;
  savedAt?: string;
  thumb?: string;
  hosts?: string[];
  /** A backup of this city is much bigger than the saved one. */
  backup?: { savedAt: string; population: number };
}

export interface LobbyPlayerCard {
  name: string;
  online: boolean;
  city?: string;
  code?: string;
  players?: number;
  color?: string;
  self?: boolean;
}

export interface RosterPlayer {
  id: string;
  name: string;
  self: boolean;
  present: boolean;
  /** What the player is doing right now (ride menu, tool, …). */
  /** Optional short activity (e.g. Mitfahren). */
  doing?: string;
  /** 0.140: the camera follows this player. */
  following?: boolean;
}

export type InspectKind = "field" | "home" | "work" | "car" | "power" | "water" | "airport" | "harbor" | "farm" | "mine" | "lumber" | "logistics" | "truck" | "construction";

export interface InspectStat {
  icon: "people" | "family" | "car" | "bolt" | "drop" | "book" | "home" | "work" | "food" | "plane" | "boat" | "truck" | "box";
  label: string;
  value: string;
  tone?: "good" | "bad";
}

export interface InspectLogisticsTruckRow {
  id: number;
  plate: string;
  driverName: string;
  cargo: "wood" | "steel" | "food" | "goods";
  orderTitle: string;
  route: string;
  cargoText: string;
}

export interface InspectConstructionJobRow {
  id: number;
  houseCell: number;
  houseLabel: string;
  upgrade: HouseUpgradeId;
  upgradeName: string;
  workerName: string;
  percent: number;
}

export interface InspectConstruction {
  companyCell: number;
  workers: number;
  maxWorkers: number;
  busyWorkers: number;
  freeWorkers: number;
  hireCost: number;
  canHire: boolean;
  canFire: boolean;
  hint: string;
  jobs: InspectConstructionJobRow[];
}

export interface InspectHouseUpgradeRow {
  id: HouseUpgradeId;
  name: string;
  shortBonus: string;
  costText: string;
  status: "done" | "building" | "available";
  percent?: number;
  workerName?: string;
  phaseLabel?: string;
  canBuild: boolean;
  disabledReason?: string | null;
}

export interface InspectHouseUpgrades {
  capacityStatus: "no_company" | "no_workers" | "all_busy" | "ready";
  firstCompanyCell: number | null;
  freeWorkers: number;
  totalWorkers: number;
  rows: InspectHouseUpgradeRow[];
}

export interface InspectLogistics {
  depotCell: number;
  drivers: number;
  maxDrivers: number;
  hireCost: number;
  canHire: boolean;
  canFire: boolean;
  hint: string;
  trucks: InspectLogisticsTruckRow[];
}

export interface InspectTruckCard {
  id: number;
  plate: string;
  driverName: string;
  depotCell: number;
  cargo: "wood" | "steel" | "food" | "goods";
  cargoLabel: string;
  loadedText: string;
  orderTitle: string;
  fromLabel: string;
  toLabel: string;
  phaseLabel: string;
  progress: number;
  effectLabel: string;
  following: boolean;
}

export interface InspectPerson {
  name: string;
  child: boolean;
  education: string;
  job: string;
  unemployed: boolean;
  activity?: string;
}

export interface InspectFamily {
  surname: string;
  cars: string[];
  members: InspectPerson[];
}

export interface InspectHire {
  name: string;
  detail: string;
  home: number;
  slot: number;
}

export interface InspectTrack {
  name: string;
  detail: string;
  home: number;
  slot: number;
  role?: "janitor" | "artist" | "mascot" | "ranger";
}

export interface InspectTrade {
  id: string;
  name: string;
  side: "import" | "export";
  /** Short effect, e.g. "+2 Nahrung". */
  detail: string;
  price: string;
  enabled: boolean;
  /** Why the deal is locked, if any. */
  hint?: string | null;
  route?: string;
  goods?: string;
  time?: string;
  capacity?: string;
  profit?: string;
}

export interface InspectRetailPrice {
  kind: "supermarket" | "gasstation";
  tier: PriceTier;
}

export interface InspectCityPolitics {
  totalResidents: number;
  percents: Record<PoliticalLeaning, number>;
  demands: CityDemandItem[];
}

export interface InspectView {
  kind: InspectKind;
  kicker: string;
  title: string;
  stats: InspectStat[];
  families: InspectFamily[];
  hires: InspectHire[];
  /** How many free seats could be filled right now (seats and people looking for work). */
  hireAll?: number;
  tracks?: InspectTrack[];
  tracksSummary?: string | null;
  trade?: InspectTrade[];
  supplyLine?: { text: string; boosted: boolean } | null;
  /** Something is missing that one tap can bring: what, and the button for it. */
  connect?: { text: string; label: string } | null;
  logistics?: InspectLogistics | null;
  construction?: InspectConstruction | null;
  houseUpgrades?: InspectHouseUpgrades | null;
  truck?: InspectTruckCard | null;
  airportFlight?: { cell: number; hasPark: boolean } | null;
  /** 0.186: Underground mine entry button on built Bergwerk cells. */
  mineEnter?: { cell: number; summary: string; workers: number } | null;
  /** 0.188: Discovery hint & quick-select for research boats on Hafen cells. */
  harborSea?: { cell: number; boats: number; firstBoatId: number } | null;
  /** 0.204: Retail price control for Supermarkt & Tankstelle. */
  retailPrice?: InspectRetailPrice | null;
  /** 0.204: Political distribution & Rathaus demands. */
  cityPolitics?: InspectCityPolitics | null;
  /** 0.207: Ski Resort snowboarding entry & snow depth readout. */
  pisteInfo?: { liftCell: number; runIndex: number; pisteName: string; liftName: string };
  skiResort?: { queue?: { model: number; name: string; waiting: number; wait: string; restaurant?: boolean }; light?: LiftLightView; style?: LiftStyleView; cell: number; runs?: number; snowDepthCm: number; system: SnowSystemView; bar?: { treat: SkiTreat | null }; rental?: boolean } | null;
  /** 0.207: Snow Cannon mode toggle (Auto / Ein / Aus). */
  snowCannon?: { cell: number; mode: SnowCannonMode; active: boolean; snowDepthCm: number; system: SnowSystemView } | null;
  /** Kicker, rail, box or pipe of the snow park. */
  funpark?: FunparkView | null;
  skatepark?: { cell: number } | null;
  seaworld?: { fish: number; max: number } | null;
  tackleShop?: { baits: number; maxBaits: number; species: number; maxSpecies: number } | null;
  /** Homes of the players: what can be done here. */
  dwelling?: { cell: number; acts: { act: HomeAct; text: string }[] } | null;
  note: string | null;
  budget: number | null;
  gift: string | null;
  /** 0.198: Show 90° clockwise rotate button in the building inspector. */
  canRotate?: boolean;
  canLook?: boolean;
  /** Other words on that button. */
  lookText?: string;
}

export interface HudControls {
  onTool: (tool: ToolId) => void;
  /** The button in the contract card: do the next thing for it. */
  onGoalStep: (step: GoalStep) => void;
  onOverlay: (overlay: "zones" | "power" | "water" | "mood" | "services" | "logistics" | "contour" | "wind" | "surf" | "traffic", enabled: boolean) => void;
  onLeave: () => void;
  onNewSolo: () => void;
  onNewCoop: () => void;
  /** Opens an own copy of one of the finished example cities. */
  onShowTown: (id: string) => void;
  onResetTown: (id: string) => void;
  onContinue: () => void;
  onOpenSolo: (code: string) => void;
  onOpenCoop: (code: string) => void;
  onPickProfile: (id: string) => void;
  onCreateProfile: (name: string, avatar?: AvatarConfig) => void;
  onUpdateProfileAvatar?: (avatar: AvatarConfig) => void;
  onDeleteProfile?: (id: string) => void;
  /** Play a profile that is only on the server so far; resolves to a message, or null when it worked. */
  onOpenProfile: (key: string) => Promise<string | null>;
  /** Made on this device: deleting takes it out of the list for everybody. */
  isOwnProfile: (id: string) => boolean;
  onSwitchProfile: () => void;
  onJoinCode: (code: string) => void;
  onOpenLobby: () => void;
  onLobbyBack: () => void;
  onSave: () => void;
  onDelete: (code: string) => void;
  onRestoreBackup: (code: string) => void;
  onBudget: (value: number) => void;
  onGift: () => void;
  onRotate?: () => void;
  /** The inspected object can be picked from the build menu once more. */
  canBuildAgain?: () => boolean;
  onBuildAgain?: () => void;
  onLook?: () => void;
  onHire: (home: number, slot: number) => void;
  /** Fill every free seat of the selected workplace. */
  onHireAll: () => void;
  onTourismTrack?: (home: number, slot: number, role: "janitor" | "artist" | "mascot" | "ranger") => void;
  onTrade: (deal: string) => void;
  onLogistics?: (action: "hire" | "fire") => void;
  onConstruction?: (action: "hire" | "fire") => void;
  onHouseUpgrade?: (upgrade: HouseUpgradeId) => void;
  onBlockedAction?: (reason: string) => void;
  onSelectConstructionTool?: () => void;
  onConnect?: () => void;
  onFocusCell?: (cell: number) => void;
  onSelectTruck?: (id: number) => void;
  onFollowTruck?: (id: number) => void;
  onFocusDepot?: (cell: number) => void;
  onStartPlaneFlight?: (kind: PlaneKind, airportCell: number) => void;
  onEnterMine?: (mineCell: number) => void;
  onSelectHarborBoat?: (boatId: number) => void;
  onStartWakeboarding?: (harborCell: number, role: "driver" | "rider") => void;
  onStartSurfing?: (harborCell: number) => void;
  onSkiTreat?: (id: SkiTreat) => void;
  onSkate?: (cell: number) => void;
  onSkateBuild?: (cell: number) => void;
  onSeaworld?: () => void;
  onTackleShop?: (tab?: "baits" | "records") => void;
  onDwelling?: (cell: number, act: HomeAct) => void;
  onStartSnowboarding?: (cell: number, rideLift?: boolean, run?: number) => void;
  onEnterSummitRestaurant?: (cell: number) => void;
  onSnowCannonMode?: (mode: SnowCannonMode) => void;
  onLiftLight?: (cell: number) => void;
  onShapeRun?: (cell: number, run?: number) => void;
  onPisteFunpark?: (cell: number, run: number, action: "roll" | "remove") => void;
  onEditLift?: (cell: number) => void;
  onLiftStyle?: (cell: number, style: { name?: string; color?: number; runIndex?: number; runName?: string }) => void;
  onOpenLift?: (cell: number) => void;
  onFunpark?: { preview: (tune: FunparkTune) => void; save: (tune: FunparkTune | null) => void; snap: () => void };
  onAllSnowCannons?: (mode: SnowCannonMode) => void;
  onRetailPrice?: (tier: PriceTier) => void;
  onOpenFamilyDirectory?: () => void;
  onCloseInspect: () => void;
  onStartLevel: (id: number) => void;
  onStartLevelCoop: (id: number) => void;
  onRetryLevel: () => void;
  onNextLevel: () => void;
  onOpenLevelSelect: () => void;
  onToggleBrief: () => void;
  onCloseBrief: () => void;
  onToggleRoster: () => void;
  onToggleChat: () => void;
  onSendChat: (text: string) => void;
  onFocusPlayer: (id: string) => void;
  /** 0.140: follow a teammate's camera (toggle). */
  onFollowPlayer: (id: string) => void;
  /** 0.140: send a short reaction (index into REACTIONS). */
  onReact: (id: number) => void;
  onNameReady: (name: string) => void;
  onTogglePan: () => void;
  onToggleOrbit: () => void;
  onCycleOverlay: () => void;
  onSelectOverlay?: (mode: "off" | "zones" | "power" | "water" | "mood" | "services" | "logistics" | "contour" | "wind" | "surf" | "traffic") => void;
  onPowerBreakdown?: () => PowerBreakdown | null;
  /** Desktop zoom buttons: +1 = heran, −1 = weg. */
  onZoom: (dir: 1 | -1) => void;
  onCompactPanel: (panel: "menu" | "demand" | "stats") => void;
  onRoomNameChange?: (name: string) => void;
  onQuality: (preset: "auto" | "high" | "medium" | "low") => void;
  onRelaxed?: (on: boolean) => void;
  /** Local-only fake peer for testing roster / park marks / coaster seats. */
  onDemoBuddy?: (on: boolean) => void;
}

const money = new Intl.NumberFormat("de-DE");

export function compactMoney(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(".", ",")} Mio`;
  if (abs >= 10_000) return `${Math.round(value / 1000)} k`;
  return money.format(value);
}

export type QuestProgress = (bit: number) => GoalProgress;

export interface Hud {
  setCompass: (view: number) => void;
  setTool: (tool: ToolId) => void;
  setStats: (meta: SimMeta, progress?: QuestProgress, step?: (bit: number) => GoalStep | null) => void;
  /** New city or room: forget seen quests so loading a save does not celebrate old ones. */
  resetQuests: () => void;
  setStatus: (text: string) => void;
  setHint: (text: string) => void;
  /** Important feedback (rejections, refunds): shows the slim status line for a moment even while building. */
  flashStatus: (text: string) => void;
  setMode: (text: string) => void;
  setPlayers: (text: string) => void;
  setJoined: (joined: boolean) => void;
  setLobby: (open: boolean) => void;
  setLobbyLoading: (busy: boolean, message?: string, key?: string) => void;
  setLobbyStage: (stage: "profiles" | "cities") => void;
  /** `open`: everybody else's, from the server. */
  setProfiles: (profiles: PlayerProfile[], activeId: string | null, open?: OpenProfile[]) => void;
  /** How the copy on the server is doing. */
  setCloud: (status: CloudStatus) => void;
  /** Fill the expandable lobby profile sheet (cross-city stats). */
  setProfileStats: (stats: ProfileStats | null) => void;
  setProfileError: (text: string) => void;
  setHost: (text: string) => void;
  setSaveNote: (text: string) => void;
  showSaveToast: (text?: string) => void;
  setContinueVisible: (visible: boolean) => void;
  setLobbyBackVisible: (visible: boolean) => void;
  setRooms: (rooms: RoomCard[]) => void;
  setLobbyPlayers: (players: LobbyPlayerCard[]) => void;
  setLobbyHomeTab: (tab: "cities" | "players") => void;
  setLevelUnlock: (unlocked: number, current?: number | null) => void;
  setPlayKind: (kind: "free" | "level") => void;
  setLevelBrief: (status: LevelStatus | null) => void;
  setMission: (summary: string) => void;
  setBriefOpen: (open: boolean) => void;
  setRoster: (players: RosterPlayer[], note: string) => void;
  setRosterOpen: (open: boolean) => void;
  /** Friends who are not here, and when they played last. */
  setAway: (friends: readonly LastPlayed[]) => void;
  setChatOpen: (open: boolean) => void;
  setChatMessages: (messages: ChatMessage[], selfId: string) => void;
  setChatUnread: (count: number) => void;
  setChatEnabled: (enabled: boolean, note: string) => void;
  setPanMode: (on: boolean) => void;
  setOrbitMode: (on: boolean) => void;
  setMenuOpen: (open: boolean) => void;
  setDemandOpen: (open: boolean) => void;
  setPeerCursors: (cursors: { id: string; name: string; doing?: string; x: number; y: number }[]) => void;
  /** Compact coop strip: what partners are doing (Autoscooter-Menü, …). */
  setPeerDoing: (lines: { name: string; doing: string }[]) => void;
  setBuildCursor: (view: { x: number; y: number; label: string; hint?: string; turns?: boolean; kind?: "build" | "orbit" | "line" | "pipe" | "erase" } | null) => void;
  pulseFunds: (tone?: "good" | "bad") => void;
  setInspecting: (open: boolean) => void;
  showNameGate: (open: boolean, preset?: string) => void;
  setGateError: (text: string) => void;
  showLevelEnd: (view: { won: boolean; title: string; text: string; next: boolean }) => void;
  hideLevelEnd: () => void;
  showInspect: (view: InspectView) => void;
  /** Another building: start reading at the top again. */
  inspectFromTop: () => void;
  hideInspect: () => void;
  setPlayerName: (name: string) => void;
  setRoomName: (name: string) => void;
  setOverlays: (overlays: { zones: boolean; power: boolean; water: boolean; mood: boolean; services: boolean; logistics: boolean; contour: boolean; wind: boolean; surf: boolean; traffic: boolean }) => void;
  setQuality: (preset: "auto" | "high" | "medium" | "low") => void;
  /** Local test Mitspieler checkbox under Nachfrage & Einstellungen. */
  setDemoBuddy: (on: boolean) => void;
  setLockedTools: (locks: Partial<Record<ToolId, string | null>>) => void;
  /** What a tool still needs before it can be used, or null. */
  toolLock: (tool: ToolId) => string | null;
  /** Free-city rank for build-menu progressive disclosure; levelMode shows every tile. */
  setBuildUnlock: (rank: number, levelMode?: boolean) => void;
  /** Build hotkeys: 1–9 opens a category palette (and the menu). */
  selectBuildCategory: (index: number) => void;
  /** Palette hotkey (R T Z U I O) → tool, or null. */
  paletteTool: (key: string) => ToolId | null;
  closeOverlays: () => boolean;
  clearToast: () => void;
  playerName: () => string;
  roomName: () => string;
  mapGenOptions: () => MapGenOptions;
  /** Lobby checkbox: start the next city without tutorial contracts. */
  relaxedMode: () => boolean;
  /** Season the next city begins with. */
  startSeason: () => SeasonPlan;
}

export function createHud(events: HudControls): Hud {
  const buildMenu = mountBuildMenu(required("#build-tabs"), required("#build-grids"));
  const toolButtons = [...document.querySelectorAll<HTMLButtonElement>("#dock button[data-tool]")];
  const togglePan = requiredButton("#toggle-pan");
  const togglePanHud = requiredButton("#toggle-pan-hud");
  const toggleOrbit = requiredButton("#toggle-orbit");
  const toggleOverlayHud = requiredButton("#toggle-overlay-hud");
  const overlayHudLabel = required("#overlay-hud-label");
  const buildCursorHint = required("#build-cursor-hint");
  const toggleDemand = requiredButton("#toggle-demand");
  const peerCursors = required("#peer-cursors");
  const peerDoing = required("#peer-doing");
  const buildCursor = required("#build-cursor");
  const buildCursorTool = required("#build-cursor-tool");
  const buildCursorTurn = required("#build-cursor-turn");
  const funds = required<HTMLElement>("#funds");
  let fundsPulseTimer = 0;
  const clock = required("#clock");
  const weather = required<HTMLElement>("#weather");
  const weatherLabel = required("#weather-label");
  const vibeLabel = required("#vibe-label");
  const seasonLabel = required("#season-label");
  const pop = required("#pop");
  const popFull = required("#pop-full");
  const fundsFull = required("#funds-full");
  const jobs = required("#jobs");
  const power = required("#power");
  const water = required("#water");
  const food = required("#food");
  const foodStock = required("#food-stock");
  const wood = required("#wood");
  const woodStock = required("#wood-stock");
  const steel = required("#steel");
  const steelStock = required("#steel-stock");
  const traffic = required("#traffic");
  const status = required("#status");
  const hint = required("#hint");
  let flashTimer = 0;
  const mode = required("#mode");
  const players = required("#players");
  const leave = requiredButton("#leave");
  const room = requiredInput("#room");
  const name = requiredInput("#name");
  const lobby = required("#lobby");
  // 0.138.1: without an open city the lobby is the main menu — X/Esc must not close it into an empty island.
  let lobbyLocked = true;
  const host = document.querySelector<HTMLElement>("#host-note");
  required("#room-list");
  const liveBlock = required("#lobby-live");
  let awayStamp = "";
  const liveList = required("#live-rooms");
  const liveHeading = required("#live-heading");
  const liveNote = required("#live-note");
  const inspector = required("#inspector");
  const budgetWrap = required("#insp-budget-wrap");
  const budget = requiredInput("#insp-budget");
  const budgetLabel = required("#insp-budget-label");
  const gift = requiredButton("#insp-gift");
  const rotateBtn = requiredButton("#insp-rotate");
  const againBtn = requiredButton("#insp-again");
  const lookBtn = requiredButton("#insp-look");
  const stats = required("#insp-stats");
  const families = required("#insp-families");
  const hires = required("#insp-hires");
  const tracks = required("#insp-tracks");
  const trade = required("#insp-trade");
  const note = required("#insp-note");
  const toggleRail = requiredButton("#toggle-rail");
  const toggleLabel = required("#toggle-label");
  const toolKarte = requiredButton("#tool-karte");
  const toolKarteBild = required<HTMLImageElement>("#tool-karte img");
  const notes = required("#notes");
  const notesCurrent = required("#notes-current");
  const notesList = required("#notes-list");
  const brief = required("#brief");
  const briefKicker = required("#brief-kicker");
  const briefTitle = required("#brief-title");
  const briefText = required("#brief-text");
  const briefPay = required("#brief-pay");
  const briefGoals = required("#brief-goals");
  const briefTime = required("#brief-time");
  const briefRetry = requiredButton("#brief-retry");
  const briefGo = requiredButton("#brief-go");
  let briefStep: GoalStep | null = null;
  briefGo.addEventListener("click", () => briefStep && events.onGoalStep(briefStep));
  const mission = required("#mission-summary");
  const roster = required("#roster");
  const rosterList = required("#roster-list");
  const rosterNote = required("#roster-note");
  // Both in the menu and beside the friends in the city
  const awayBoxes = [document.createElement("div"), document.createElement("div")];
  for (const box of awayBoxes) {
    box.className = "roster-away";
    box.hidden = true;
  }
  rosterList.after(awayBoxes[0]!);
  required("#lobby-live").after(awayBoxes[1]!);
  const chat = required("#chat");
  const chatLog = required("#chat-log");
  const chatNote = required("#chat-note");
  const chatInput = requiredInput("#chat-input");
  const chatSend = requiredButton("#chat-send");
  const chatBadge = required("#chat-badge");
  const openChat = requiredButton("#open-chat");
  const nameGate = required("#name-gate");
  const gateName = requiredInput("#gate-name");
  const gateError = required("#gate-error");
  const levelGrid = required("#level-grid");
  const levelEnd = required("#level-end");
  const levelEndSheet = required(".level-sheet");
  const toast = required("#toast");
  const toastKicker = required("#toast-kicker");
  const toastTitle = required("#toast-title");
  const toastPay = required("#toast-pay");
  const toastNext = required("#toast-next");
  const quest = required("#quest");
  const questMain = requiredButton("#open-brief");
  const questCollapse = requiredButton("#quest-collapse");
  const questKicker = required("#quest-kicker");
  const questTitle = required("#quest-title");
  const questText = required("#quest-text");
  const questPay = required("#quest-pay");
  const questFill = required<HTMLElement>("#quest-fill");
  const questRing = required<SVGCircleElement>("#quest-ring");
  const questCount = required("#quest-count");
  let questKey = "";
  let questStateTimer = 0;
  let seenLevelDone: number | null = null;
  const saveToast = required("#save-toast");
  const rank = required("#rank");
  let seenGoals: number | null = null;
  let toastTimer = 0;
  let saveToastTimer = 0;
  let levelMode = false;
  for (const level of LEVELS) {
    const card = document.createElement("div");
    card.className = "level-card";
    card.dataset.level = String(level.id);
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.level = String(level.id);
    button.addEventListener("click", () => {
      if (button.disabled) return;
      events.onStartLevelCoop(level.id);
    });
    card.append(button);
    levelGrid.append(card);
  }
  // 0.138: the full patch notes (~90 kB of text) load as their own small chunk right after start-up
  // instead of riding in the main bundle; the panel fills a moment later.
  const notesVersion = required("#notes-version");
  void import("./changelog.ts").then(({ sortedNotes, noteIso }) => {
    const notesSorted = sortedNotes();
    const latest = notesSorted[0];
    if (!latest) return;
    notesVersion.textContent = latest.version;
    notesCurrent.append(renderNote(latest, true, noteIso));
    for (const entry of notesSorted.slice(1)) notesList.append(renderNote(entry, false, noteIso));
  }).catch((error: unknown) => console.warn("[notes] changelog failed to load", error));
  const notesTabChangelog = requiredButton("#notes-tab-changelog");
  const notesTabChecklist = requiredButton("#notes-tab-checklist");
  const notesPaneChangelog = required("#notes-pane-changelog");
  const notesPaneChecklist = required("#notes-pane-checklist");
  const checklist = mountTestChecklist({
    container: notesPaneChecklist,
    getPlayerName: () => {
      const current = lastProfiles.find((entry) => entry.id === lastActiveProfileId);
      return current?.name || profileChipLabel.textContent?.trim() || "Spieler";
    },
    getAppVersion: () => notesVersion.textContent?.trim() || "0.201.0",
  });
  const selectNotesTab = (tab: "changelog" | "checklist") => {
    const isChecklist = tab === "checklist";
    notesTabChangelog.classList.toggle("active", !isChecklist);
    notesTabChangelog.setAttribute("aria-selected", String(!isChecklist));
    notesTabChecklist.classList.toggle("active", isChecklist);
    notesTabChecklist.setAttribute("aria-selected", String(isChecklist));
    notesPaneChangelog.hidden = isChecklist;
    notesPaneChecklist.hidden = !isChecklist;
    if (isChecklist) checklist.refresh();
  };
  notesTabChangelog.addEventListener("click", () => selectNotesTab("changelog"));
  notesTabChecklist.addEventListener("click", () => selectNotesTab("checklist"));

  const paintNotes = (open: boolean) => {
    notes.hidden = !open;
    if (open && !notesPaneChecklist.hidden) checklist.refresh();
  };
  requiredButton("#open-notes").addEventListener("click", () => paintNotes(notes.hidden));
  requiredButton("#open-news").addEventListener("click", () => showNews(allNews, latest()));
  requiredButton("#notes-close").addEventListener("click", () => paintNotes(false));
  let menuOpen = !isCompactHud();
  let activeTool: ToolId = "inspect";
  let demandOpen = false;
  const paintMenu = () => {
    document.body.dataset.menu = menuOpen ? "open" : "closed";
    // With a tool in hand the big button puts it away, otherwise it folds the cards in and out
    const building = activeTool !== "inspect";
    document.body.dataset.building = building ? "on" : "off";
    toggleLabel.textContent = building || menuOpen ? "Fertig" : "Bauen";
    toggleRail.setAttribute("aria-expanded", String(menuOpen));
    toggleRail.setAttribute("aria-pressed", String(menuOpen));
    const label = building ? "Bauen beenden (Esc)" : menuOpen ? "Baumenü zuklappen" : "Baumenü aufklappen";
    toggleRail.setAttribute("aria-label", label);
    toggleRail.title = label;
  };
  const paintDemandOpen = () => {
    document.body.dataset.demand = demandOpen ? "open" : "closed";
    toggleDemand.setAttribute("aria-expanded", String(demandOpen));
    toggleDemand.classList.toggle("active", demandOpen);
  };
  toggleRail.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (devTap()) openDevMenu();
    if (activeTool !== "inspect") {
      events.onTool("inspect");
      return;
    }
    menuOpen = !menuOpen;
    paintMenu();
    if (menuOpen) events.onCompactPanel("menu");
  });
  toggleDemand.addEventListener("click", () => {
    demandOpen = !demandOpen;
    paintDemandOpen();
    if (demandOpen) events.onCompactPanel("demand");
  });
  requiredButton("#demand-close").addEventListener("click", () => {
    demandOpen = false;
    paintDemandOpen();
  });
  const werte = mountWerte();
  onCompactHudChange((compact) => {
    if (compact) {
      menuOpen = false;
      demandOpen = false;
    } else {
      menuOpen = true;
      demandOpen = false;
    }
    paintMenu();
    paintDemandOpen();
  });
  paintMenu();
  paintDemandOpen();

  toolButtons.forEach((button) => {
    button.addEventListener("click", () => {
      events.onTool(button.dataset.tool as ToolId);
      if (isCompactHud()) {
        menuOpen = false;
        paintMenu();
      }
    });
  });
  togglePan.addEventListener("click", () => {
    events.onTogglePan();
    if (isCompactHud()) {
      menuOpen = false;
      paintMenu();
    }
  });
  toolKarte.addEventListener("click", (event) => {
    event.stopPropagation();
    menuOpen = !menuOpen;
    paintMenu();
    if (menuOpen) events.onCompactPanel("menu");
  });
  togglePanHud.addEventListener("click", () => events.onTogglePan());
  toggleOrbit.addEventListener("click", () => {
    events.onToggleOrbit();
    if (isCompactHud()) {
      menuOpen = false;
      paintMenu();
    }
  });
  const overlayPicker = document.querySelector<HTMLElement>("#overlay-picker");
  const overlayHudWrap = document.querySelector<HTMLElement>("#overlay-hud-wrap");
  let overlayHoldTimer = 0;
  let overlayHoldOpened = false;
  const setOverlayPickerOpen = (open: boolean) => {
    if (!overlayPicker) return;
    overlayPicker.hidden = !open;
    toggleOverlayHud.setAttribute("aria-expanded", String(open));
    toggleOverlayHud.classList.toggle("picker-open", open);
  };
  const clearOverlayHold = () => {
    if (overlayHoldTimer) {
      window.clearTimeout(overlayHoldTimer);
      overlayHoldTimer = 0;
    }
  };
  toggleOverlayHud.addEventListener("contextmenu", (ev) => ev.preventDefault());
  toggleOverlayHud.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    overlayHoldOpened = false;
    clearOverlayHold();
    overlayHoldTimer = window.setTimeout(() => {
      overlayHoldTimer = 0;
      overlayHoldOpened = true;
      setOverlayPickerOpen(true);
      playSfx("click");
    }, 350);
  });
  toggleOverlayHud.addEventListener("pointerup", clearOverlayHold);
  toggleOverlayHud.addEventListener("pointercancel", clearOverlayHold);
  toggleOverlayHud.addEventListener("pointerleave", clearOverlayHold);
  toggleOverlayHud.addEventListener("click", (ev) => {
    if (overlayHoldOpened) {
      ev.preventDefault();
      ev.stopPropagation();
      overlayHoldOpened = false;
      return;
    }
    if (overlayPicker && !overlayPicker.hidden) {
      setOverlayPickerOpen(false);
      return;
    }
    events.onCycleOverlay();
  });
  // Power at a glance: balance above (+Überschuss / −fehlt), Erzeugung/Verbrauch below. A tap opens the breakdown.
  const markPower = required<HTMLButtonElement>("#mark-power");
  const powerMade = required<HTMLElement>("#power-made");
  const powerNeed = required<HTMLElement>("#power-need");
  const powerPanel = document.createElement("aside");
  powerPanel.id = "power-panel";
  powerPanel.hidden = true;
  powerPanel.setAttribute("role", "dialog");
  powerPanel.setAttribute("aria-label", "Strom-Übersicht");
  document.body.append(powerPanel);
  let powerNetOn = false;
  let powerShown = "";
  let powerPanelStamp = "";
  const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const renderPowerPanel = (force = false): void => {
    if (powerPanel.hidden) return;
    const data = events.onPowerBreakdown?.();
    if (!data) return;
    const stamp = `${data.supply}/${data.need}/${powerNetOn ? 1 : 0}/${data.sources.map((s) => `${s.label}:${s.value}:${s.count ?? 0}`).join(",")}/${data.consumers.map((c) => `${c.label}:${c.value}`).join(",")}/${Math.round(data.battery.charge)}`;
    if (!force && stamp === powerPanelStamp) return;
    powerPanelStamp = stamp;
    const balTone = data.balance < 0 ? "bad" : data.need > data.supply * 0.9 && data.need > 0 ? "near" : "good";
    const balText = data.balance > 0 ? `+${money.format(data.balance)} Überschuss` : data.balance < 0 ? `−${money.format(-data.balance)} fehlt` : "Ausgeglichen";
    const srcRows = data.sources.length
      ? data.sources.map((s) => `<li><span>${escHtml(s.label)}${s.count && s.count > 1 ? ` (${s.count})` : ""}</span><b>+${money.format(s.value)}</b></li>`).join("")
      : '<li class="pp-empty">Noch kein Kraftwerk gebaut</li>';
    const batRow = data.battery.count > 0
      ? `<li><span>Speicher (${data.battery.count}) · ${data.battery.max > 0 ? Math.round((data.battery.charge / data.battery.max) * 100) : 0} %</span><b>${data.battery.flow >= 0 ? `+${money.format(data.battery.flow)}` : `−${money.format(-data.battery.flow)}`}</b></li>`
      : "";
    const useRows = data.consumers.length
      ? data.consumers.map((c) => `<li><span>${escHtml(c.label)}</span><b>${money.format(c.value)}</b></li>`).join("")
      : '<li class="pp-empty">Noch kein Verbrauch</li>';
    powerPanel.innerHTML = `
      <header class="pp-head">
        <h2>Strom</h2>
        <button type="button" class="pp-close" aria-label="Schließen">×</button>
      </header>
      <div class="pp-summary" data-tone="${balTone}">
        <div><small>Erzeugung</small><b>${money.format(data.supply)}</b></div>
        <div><small>Verbrauch</small><b>${money.format(data.need)}</b></div>
        <div class="pp-bal"><small>Bilanz</small><b>${balText}</b></div>
      </div>
      <section class="pp-sec"><h3>Erzeugung</h3><ul>${srcRows}${batRow}</ul></section>
      <section class="pp-sec"><h3>Verbrauch</h3><ul>${useRows}</ul></section>
      <button type="button" class="pp-net" aria-pressed="${powerNetOn}">${powerNetOn ? "Stromnetz ausblenden" : "Stromnetz auf der Karte zeigen"}</button>
    `;
    powerPanel.querySelector(".pp-close")?.addEventListener("click", () => {
      closePowerPanel();
      playSfx("click");
    });
    powerPanel.querySelector(".pp-net")?.addEventListener("click", () => {
      viewBefore = null;
      events.onSelectOverlay?.(powerNetOn ? "off" : "power");
      playSfx("click");
    });
  };
  /** The view of the map before the panel switched the power net on. */
  let viewBefore: ReturnType<typeof overlayCycleMode> | null = null;
  const closePowerPanel = (): void => {
    if (powerPanel.hidden) return;
    powerPanel.hidden = true;
    markPower.setAttribute("aria-expanded", "false");
    if (viewBefore && powerNetOn) events.onSelectOverlay?.(viewBefore);
    viewBefore = null;
  };
  const paintPower = (made: number, need: number): void => {
    const key = `${made}/${need}`;
    if (key !== powerShown) {
      powerShown = key;
      const diff = made - need;
      powerMade.textContent = diff > 0 ? `+${compactMoney(diff)}` : diff < 0 ? `−${compactMoney(-diff)}` : "0";
      powerNeed.textContent = `${compactMoney(made)} / ${compactMoney(need)}`;
      markPower.dataset.tone = need > made ? "bad" : need > made * 0.9 && need > 0 ? "near" : "good";
      const balWord = diff >= 0 ? `+${money.format(diff)} Überschuss` : `${money.format(-diff)} fehlt`;
      markPower.title = `Strom: Erzeugung ${money.format(made)}, Verbrauch ${money.format(need)} (${balWord}). Antippen für Details.`;
      markPower.setAttribute("aria-label", markPower.title);
    }
    if (!powerPanel.hidden) renderPowerPanel(false);
  };
  markPower.setAttribute("aria-expanded", "false");
  markPower.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (powerPanel.hidden) {
      const view = (toggleOverlayHud.dataset.overlay ?? "off") as ReturnType<typeof overlayCycleMode>;
      powerPanel.hidden = false;
      markPower.setAttribute("aria-expanded", "true");
      renderPowerPanel(true);
      // The sources on the map belong to the numbers
      if (!powerNetOn) {
        viewBefore = view;
        events.onSelectOverlay?.("power");
      }
    } else closePowerPanel();
    playSfx("click");
  });
  document.addEventListener("pointerdown", (ev) => {
    if (powerPanel.hidden) return;
    const t = ev.target as Node | null;
    if (t && (powerPanel.contains(t) || markPower.contains(t))) return;
    // Moving the map keeps the panel open, a tap closes it
    if (t instanceof HTMLCanvasElement) {
      const up = (end: PointerEvent): void => {
        if (end.pointerId !== ev.pointerId) return;
        window.removeEventListener("pointerup", up, true);
        window.removeEventListener("pointercancel", up, true);
        if (end.type === "pointerup" && Math.hypot(end.clientX - ev.clientX, end.clientY - ev.clientY) < 10) closePowerPanel();
      };
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", up, true);
      return;
    }
    closePowerPanel();
  });
  overlayPicker?.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".ov-pick-btn[data-ov]");
    if (!btn) return;
    ev.stopPropagation();
    const mode = btn.dataset.ov as "off" | "zones" | "power" | "water" | "mood" | "services" | "logistics" | "contour" | "wind" | "surf" | "traffic";
    setOverlayPickerOpen(false);
    if (events.onSelectOverlay) {
      events.onSelectOverlay(mode);
    } else {
      for (const k of ["zones", "power", "water", "mood", "services", "logistics", "contour", "wind", "surf", "traffic"] as const) {
        events.onOverlay(k, k === mode);
      }
    }
    playSfx("click");
  });
  document.addEventListener("pointerdown", (ev) => {
    if (!overlayPicker || overlayPicker.hidden) return;
    if (overlayHudWrap?.contains(ev.target as Node)) return;
    setOverlayPickerOpen(false);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && overlayPicker && !overlayPicker.hidden) {
      setOverlayPickerOpen(false);
    }
  });
  for (const overlay of ["zones", "power", "water", "mood", "services", "logistics", "contour", "wind", "surf", "traffic"] as const) {
    const input = document.querySelector<HTMLInputElement>(`#ov-${overlay}`);
    input?.addEventListener("change", () => events.onOverlay(overlay, input.checked));
  }
  const gfx = document.querySelector<HTMLSelectElement>("#gfx-quality");
  gfx?.addEventListener("change", () => {
    const value = gfx.value;
    if (value === "auto" || value === "high" || value === "medium" || value === "low") events.onQuality(value);
  });
  const styleSelect = document.querySelector<HTMLSelectElement>("#gfx-style");
  if (styleSelect) {
    styleSelect.value = currentStyle();
    styleSelect.addEventListener("change", () => {
      const value = styleSelect.value;
      if (isGfxStyle(value)) setStyle(value);
    });
  }
  const islandMaker = mountIslandMaker();
  const mapRelaxed = requiredInput("#map-relaxed");
  const optRelaxed = requiredInput("#opt-relaxed");
  const optRelaxedRow = required("#opt-relaxed-row");
  const optDemoBuddy = requiredInput("#opt-demo-buddy");
  let syncingRelaxed = false;
  let syncingDemoBuddy = false;

  optRelaxed.addEventListener("change", () => {
    if (syncingRelaxed) return;
    events.onRelaxed?.(optRelaxed.checked);
  });

  const optDirect = requiredInput("#opt-direct-build");
  optDirect.checked = !buildAsks();
  optDirect.addEventListener("change", () => setBuildAsks(!optDirect.checked));

  optDemoBuddy.addEventListener("change", () => {
    if (syncingDemoBuddy) return;
    events.onDemoBuddy?.(optDemoBuddy.checked);
  });

  const profileStage = required("#lobby-profiles");
  const homeStage = required("#lobby-home");
  const profileGrid = required("#profile-grid");
  const profileForm = required<HTMLFormElement>("#profile-create");
  const profileName = requiredInput("#profile-name");
  const profileError = required("#profile-create-error");
  const profileDeleteModal = document.querySelector<HTMLElement>("#profile-delete-modal");
  const profileDeleteTitle = document.querySelector<HTMLElement>("#profile-delete-title");
  const profileDeleteText = document.querySelector<HTMLElement>("#profile-delete-text");
  const profileDeleteCancel = document.querySelector<HTMLButtonElement>("#profile-delete-cancel");
  const profileDeleteConfirm = document.querySelector<HTMLButtonElement>("#profile-delete-confirm");
  let pendingDeleteProfileId: string | null = null;
  const closeProfileDeleteConfirm = () => {
    pendingDeleteProfileId = null;
    if (profileDeleteModal) profileDeleteModal.hidden = true;
  };
  const openProfileDeleteConfirm = (profile: PlayerProfile) => {
    if (!profileDeleteModal || !profileDeleteTitle || !profileDeleteText) {
      events.onDeleteProfile?.(profile.id);
      return;
    }
    pendingDeleteProfileId = profile.id;
    profileDeleteTitle.textContent = `Profil „${profile.name}“ wirklich löschen?`;
    profileDeleteText.textContent = events.isOwnProfile(profile.id)
      ? "Das Profil verschwindet aus der Liste, auch für alle anderen. Die Städte bleiben und sind weiter spielbar."
      : "Das Profil wird nur von diesem Gerät entfernt. In der Liste bleibt es stehen.";
    profileDeleteModal.hidden = false;
  };
  profileDeleteCancel?.addEventListener("click", closeProfileDeleteConfirm);
  profileDeleteModal?.addEventListener("click", (ev) => {
    if (ev.target === profileDeleteModal) closeProfileDeleteConfirm();
  });
  profileDeleteConfirm?.addEventListener("click", () => {
    const id = pendingDeleteProfileId;
    closeProfileDeleteConfirm();
    if (id) events.onDeleteProfile?.(id);
  });
  const lobbyTitle = required("#lobby-title");
  const cityGrid = required("#city-grid");
  const playersList = document.querySelector<HTMLElement>("#players-list");
  const playersNote = document.querySelector<HTMLElement>("#players-note");
  const citiesPane = required("#lobby-pane-cities");
  const playersPane = document.querySelector<HTMLElement>("#lobby-pane-players");
  const tabCities = document.querySelector<HTMLButtonElement>("#lobby-tab-cities");
  const tabPlayers = document.querySelector<HTMLButtonElement>("#lobby-tab-players");
  const lobbyLoading = required("#lobby-loading");
  const lobbyLoadingText = required("#lobby-loading-text");
  const lobbyError = required("#lobby-error");
  let roomsBusy = false;
  let lobbyTouchedAt = -1e9;
  // 0.303.49: solange ein Finger oder die Maustaste unten ist, wird die Städteliste nicht neu gebaut (sonst geht der Klick verloren).
  let lobbyPointerDown = false;
  document.addEventListener("pointerdown", () => { lobbyPointerDown = true; }, { capture: true, passive: true });
  for (const kind of ["pointerup", "pointercancel"]) window.addEventListener(kind, () => { lobbyPointerDown = false; lobbyTouchedAt = performance.now(); }, { capture: true, passive: true });
  for (const kind of ["pointerdown", "touchstart"]) document.addEventListener(kind, () => { lobbyTouchedAt = performance.now(); }, { capture: true, passive: true });
  let roomsStamp = "";
  let lobbyHomeTab: "cities" | "players" = "cities";
  let playersStamp = "";
  const paintLobbyHomeTab = (tab: "cities" | "players") => {
    lobbyHomeTab = playersPane ? tab : "cities";
    const cities = lobbyHomeTab === "cities";
    citiesPane.hidden = !cities;
    if (playersPane) playersPane.hidden = cities;
    tabCities?.setAttribute("aria-selected", cities ? "true" : "false");
    tabPlayers?.setAttribute("aria-selected", cities ? "false" : "true");
    tabCities?.classList.toggle("active", cities);
    tabPlayers?.classList.toggle("active", !cities);
    if (!profileStage.hidden) return;
    lobbyTitle.textContent = cities ? "Welche Stadt bauen wir?" : "Wer ist online?";
  };
  tabCities?.addEventListener("click", () => paintLobbyHomeTab("cities"));
  tabPlayers?.addEventListener("click", () => paintLobbyHomeTab("players"));
  const levelProgress = required("#level-progress");
  const joinCode = document.querySelector<HTMLInputElement>("#join-code");
  const profileChipAvatar = required("#lobby-profile-avatar");
  const profileChipLabel = required("#lobby-profile-label");
  const profileChipHint = required("#lobby-profile-hint");
  const profilePanel = required<HTMLDetailsElement>("#lobby-profile-panel");
  const profileStatsEl = required("#lobby-profile-stats");
  const moneyShort = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 });
  const paintProfileHint = () => {
    profileChipHint.textContent = profilePanel.open ? "Profil schließen" : "Profil öffnen";
  };
  profilePanel.addEventListener("toggle", paintProfileHint);
  paintProfileHint();
  const openCreatePanel = () => islandMaker.open();
  requiredButton("#lobby-create").addEventListener("click", openCreatePanel);
  let stopLobbyLoadingTicker: (() => void) | null = null;
  let lobbyLoadingTip = lobbyLoading.querySelector<HTMLElement>(".lobby-loading-tip");
  if (!lobbyLoadingTip) {
    lobbyLoadingTip = document.createElement("p");
    lobbyLoadingTip.className = "lobby-loading-tip";
    (lobbyLoading.querySelector(".lobby-loading-card") ?? lobbyLoading).append(lobbyLoadingTip);
  }
  const paintLobbyLoading = (busy: boolean, message?: string, key?: string) => {
    roomsBusy = busy;
    lobby.dataset.loading = busy ? "on" : "off";
    lobbyLoading.hidden = !busy;
    stopLobbyLoadingTicker?.();
    stopLobbyLoadingTicker = null;
    if (busy) {
      stopLobbyLoadingTicker = startLoadingTicker((frame) => {
        lobbyLoadingText.textContent = `Lädt · ${frame.message}`;
        if (lobbyLoadingTip) lobbyLoadingTip.textContent = frame.tip;
      });
    } else {
      lobbyLoadingText.textContent = message || "Lädt…";
      if (lobbyLoadingTip) lobbyLoadingTip.textContent = "";
    }
    if (busy) {
      lobbyError.hidden = true;
      lobbyError.textContent = "";
    }
    for (const card of cityGrid.querySelectorAll<HTMLElement>(".city-card")) {
      const on = busy && key !== undefined && card.dataset.code === key;
      card.classList.toggle("loading", on);
      const label = card.querySelector(".city-loading-label");
      if (on) {
        if (!label) {
          const stamp = document.createElement("span");
          stamp.className = "city-loading-label";
          stamp.textContent = "Lädt…";
          card.querySelector(".city-card-body")?.append(stamp);
        }
      } else {
        label?.remove();
      }
    }
    if (busy) islandMaker.close();
    document.querySelector("#lobby-join")?.classList.toggle("loading", busy && key === "join");
  };
  requiredButton("#solo-new").addEventListener("click", () => events.onNewCoop());
  const townGrid = required("#town-grid");
  townGrid.replaceChildren(...SHOW_TOWNS.map((town) => townCard(town, () => events.onShowTown(town.id), () => events.onResetTown(town.id))));
  document.querySelector("#lobby-join")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (joinCode) events.onJoinCode(joinCode.value);
  });
  requiredButton("#lobby-switch-profile").addEventListener("click", () => {
    profilePanel.open = false;
    events.onSwitchProfile();
  });
  requiredButton("#zoom-in").addEventListener("click", () => events.onZoom(1));
  requiredButton("#zoom-out").addEventListener("click", () => events.onZoom(-1));
  const avatarEditor = new AvatarEditor(document.body);
  let lastProfiles: PlayerProfile[] = [];
  let lastOpen: OpenProfile[] = [];
  let formBySelf = false;
  let lastActiveProfileId: string | null = null;
  const profileNewBtn = requiredButton("#profile-new-btn");
  const openProfileCreate = () => {
    profileForm.hidden = false;
    profileError.hidden = true;
    profileError.textContent = "";
    profileName.value = "";
    profileName.focus();
  };
  profileNewBtn.addEventListener("click", openProfileCreate);
  requiredButton("#lobby-edit-avatar").addEventListener("click", () => {
    const active = lastProfiles.find((p) => p.id === lastActiveProfileId) ?? lastProfiles[0] ?? null;
    if (!active) return;
    profilePanel.open = false;
    avatarEditor.open({
      title: "Charakter anpassen",
      subtitle: active.name,
      confirmLabel: "Speichern",
      initial: profileAvatar(active),
      onConfirm: (cfg) => events.onUpdateProfileAvatar?.(cfg),
      onCancel: () => {},
    });
  });
  requiredButton("#profile-create-cancel").addEventListener("click", () => {
    profileForm.hidden = true;
    profileError.hidden = true;
    profileError.textContent = "";
  });
  profileForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const clean = cleanProfileName(profileName.value);
    if (!clean) {
      profileError.textContent = "Bitte einen Namen eingeben.";
      profileError.hidden = false;
      profileName.focus();
      return;
    }
    if (lastProfiles.length >= MAX_PROFILES) {
      profileError.textContent = `Mehr Profile passen auf diesem Gerät nicht (höchstens ${MAX_PROFILES}).`;
      profileError.hidden = false;
      return;
    }
    profileError.hidden = true;
    profileError.textContent = "";
    avatarEditor.open({
      title: "Dein Charakter",
      subtitle: clean,
      confirmLabel: "Profil erstellen",
      initial: defaultAvatarForSeed(clean),
      reveal: true,
      onConfirm: (cfg) => {
        profileForm.hidden = true;
        events.onCreateProfile(clean, cfg);
        playAvatarEntrance(clean, cfg);
      },
      onCancel: () => {
        profileName.focus();
      },
    });
  });
  requiredButton("#solo-continue").addEventListener("click", () => events.onContinue());
  requiredButton("#lobby-back").addEventListener("click", () => events.onLobbyBack());
  requiredButton("#lobby-close").addEventListener("click", () => events.onLobbyBack());
  requiredButton("#open-lobby").addEventListener("click", () => events.onOpenLobby());
  const setQuestCollapsed = (collapsed: boolean) => {
    quest.dataset.collapsed = collapsed ? "on" : "off";
    document.body.dataset.quest = collapsed ? "collapsed" : "open";
    const label = collapsed ? "Auftrag ausklappen" : "Auftrag einklappen";
    questCollapse.setAttribute("aria-label", label);
    questCollapse.title = label;
  };
  questMain.addEventListener("click", () => {
    if (quest.dataset.collapsed === "on" && isCompactHud()) {
      setQuestCollapsed(false);
      return;
    }
    events.onToggleBrief();
  });
  questCollapse.addEventListener("click", (event) => {
    event.stopPropagation();
    setQuestCollapsed(quest.dataset.collapsed !== "on");
  });
  onCompactHudChange((compact) => {
    if (!compact) setQuestCollapsed(false);
  });
  const topbar = required("#topbar");
  const dock = required("#dock");
  mountHudLayout({
    topbar,
    dock,
    quest,
    rail: document.querySelector<HTMLElement>("#rail"),
    brief: document.querySelector<HTMLElement>("#brief"),
    toast: document.querySelector<HTMLElement>("#toast"),
  });
  requiredButton("#brief-close").addEventListener("click", () => events.onCloseBrief());
  requiredButton("#open-players").addEventListener("click", () => events.onToggleRoster());
  requiredButton("#roster-close").addEventListener("click", () => events.onToggleRoster());
  const reactRow = document.querySelector<HTMLElement>("#roster-react");
  if (reactRow) {
    reactRow.replaceChildren(...REACTIONS.map((word, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = word;
      button.addEventListener("click", () => events.onReact(index));
      return button;
    }));
  }
  openChat.addEventListener("click", () => events.onToggleChat());
  requiredButton("#chat-close").addEventListener("click", () => events.onToggleChat());
  required("#chat-form").addEventListener("submit", (event) => {
    event.preventDefault();
    events.onSendChat(chatInput.value);
    chatInput.value = "";
    chatInput.focus();
  });
  const stopPanelWheel = (event: WheelEvent) => event.stopPropagation();
  chat.addEventListener("wheel", stopPanelWheel, { passive: true });
  chatLog.addEventListener("wheel", stopPanelWheel, { passive: true });
  chatLog.addEventListener("touchmove", (event) => event.stopPropagation(), { passive: true });
  inspector.addEventListener("wheel", stopPanelWheel, { passive: true });
  required("#rail").addEventListener("wheel", stopPanelWheel, { passive: true });
  required("#rail").addEventListener("touchmove", (event) => event.stopPropagation(), { passive: true });
  requiredButton("#gate-enter").addEventListener("click", () => events.onNameReady(gateName.value));
  gateName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") events.onNameReady(gateName.value);
  });
  name.addEventListener("change", () => events.onNameReady(name.value));
  const paintRoomHint = () => {
    const tag = room.value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 18) || "stadtname";
    const hintNode = document.querySelector("#level-coop-hint");
    if (hintNode) hintNode.innerHTML = `Zehn Aufgaben, allein oder mit bis zu ${ROOM_MAX_PLAYERS} Leuten. Level 1 ist frei. Koop-Raum: <code>l3-${tag}</code>.`;
    events.onRoomNameChange?.(room.value);
  };
  room.addEventListener("input", paintRoomHint);
  room.addEventListener("change", paintRoomHint);
  paintRoomHint();
  briefRetry.addEventListener("click", () => events.onRetryLevel());
  requiredButton("#level-end-next").addEventListener("click", () => events.onNextLevel());
  requiredButton("#level-end-retry").addEventListener("click", () => events.onRetryLevel());
  requiredButton("#level-end-select").addEventListener("click", () => events.onOpenLevelSelect());
  requiredButton("#save-city").addEventListener("click", () => events.onSave());
  leave.addEventListener("click", () => events.onLeave());
  requiredButton("#insp-close").addEventListener("click", () => events.onCloseInspect());
  gift.addEventListener("click", () => events.onGift());
  rotateBtn.addEventListener("click", () => events.onRotate?.());
  againBtn.addEventListener("click", () => events.onBuildAgain?.());
  lookBtn.addEventListener("click", () => events.onLook?.());
  budget.addEventListener("input", () => {
    budgetLabel.textContent = `${budget.value}%`;
    events.onBudget(Number(budget.value));
  });

  function paintQuest(view: { key: string; kicker: string; title: string; text: string; pay: string; ratio: number; count: string; mini: string }): void {
    questKicker.textContent = view.kicker;
    questTitle.textContent = view.title;
    questText.textContent = view.text;
    questPay.textContent = view.pay;
    questPay.hidden = !view.pay;
    const pct = Math.round(Math.max(0, Math.min(1, view.ratio)) * 100);
    questFill.style.width = `${pct}%`;
    questRing.style.strokeDasharray = `${pct} 100`;
    questCount.textContent = view.count;
    questCount.hidden = !view.count;
    mission.textContent = view.mini;
    questMain.setAttribute("aria-label", `${view.kicker}: ${view.title}${view.count ? `, ${view.count}` : ""}${view.pay ? `, Belohnung ${view.pay}` : ""}`);
    if (questKey && view.key !== questKey) flashQuest("new");
    questKey = view.key;
  }

  function flashQuest(state: "new" | "done"): void {
    quest.dataset.state = "idle";
    void quest.offsetWidth;
    quest.dataset.state = state;
    window.clearTimeout(questStateTimer);
    questStateTimer = window.setTimeout(() => { quest.dataset.state = "idle"; }, state === "new" ? 2600 : 1400);
  }

  function celebrate(view: { kicker: string; title: string; pay: string; next: string }): void {
    toastKicker.textContent = view.kicker;
    toastTitle.textContent = view.title;
    toastPay.textContent = view.pay;
    toastPay.hidden = !view.pay;
    toastNext.textContent = view.next;
    toastNext.hidden = !view.next;
    toast.hidden = false;
    document.body.dataset.cheer = "on";
    toast.classList.remove("pop");
    void toast.offsetWidth;
    toast.classList.add("pop");
    playSfx("goal");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
      delete document.body.dataset.cheer;
      toast.classList.remove("pop");
    }, 4600);
  }

  return {
    resetQuests() {
      seenGoals = null;
      seenLevelDone = null;
      questKey = "";
    },
    setCompass: (view) => werte.setCompass(view),
    setTool(tool) {
      document.body.dataset.tool = tool;
      toolButtons.forEach((button) => {
        const on = button.dataset.tool === tool;
        button.classList.toggle("active", on);
      });
      buildMenu.showTool(tool);
      if (tool !== activeTool && tool !== "inspect") toolKarteBild.src = `${BASE_URL}karten/${tool}.webp`;
      activeTool = tool;
      paintMenu();
    },
    setStats(meta, progress, step) {
      const climate = viewClimate(meta.tick);
      clock.textContent = climate.clock;
      werte.setClock(climate.clock, climate.weatherLabel);
      weather.dataset.weather = climate.weather;
      weather.title = climate.weatherLabel;
      const season = viewSeason(meta.tick);
      const info = SEASON_INFO[season.id];
      weatherLabel.textContent = climate.weatherLabel;
      seasonLabel.textContent = `${info.name}, ${climate.tempC}°`;
      seasonLabel.title = `${info.note}${season.left === null ? "" : ` Noch ${Math.max(1, Math.round(season.left / 120))} Minuten.`}`;
      werte.setSeason(season.id, info.name, season.left === null ? null : season.part, seasonLabel.title);
      vibeLabel.textContent = climate.vibeLabel;
      vibeLabel.dataset.rush = climate.rushHour ? "on" : "off";
      funds.textContent = `${compactMoney(meta.stats.funds)} €`;
      fundsFull.textContent = `${money.format(Math.round(meta.stats.funds))} €`;
      popFull.textContent = money.format(meta.stats.population);
      const flow = required<HTMLElement>("#cashflow");
      const net = meta.ledger.income - meta.ledger.upkeep;
      flow.textContent = `${net >= 0 ? "+" : "−"}${compactMoney(Math.abs(net) / 2)} pro Sekunde`;
      flow.dataset.tone = net >= 0 ? "good" : "bad";
      pop.textContent = compactMoney(meta.stats.population);
      jobs.textContent = compactMoney(meta.stats.jobs);
      power.textContent = `${meta.stats.powerUsed}/${meta.stats.powerCapacity}`;
      power.title = meta.stats.powerCapacity > 0
        ? `Verbrauch ${meta.stats.powerUsed} · Kapazität ${meta.stats.powerCapacity}`
        : "Kein Kraftwerk";
      water.textContent = `${meta.stats.waterUsed}/${meta.stats.waterCapacity}`;
      water.title = meta.stats.waterCapacity > 0
        ? `Verbrauch ${meta.stats.waterUsed} · Kapazität ${meta.stats.waterCapacity}`
        : "Kein Wasserwerk";
      food.textContent = compactMoney(meta.stats.foodStock);
      foodStock.textContent = `Bedarf ${compactMoney(meta.stats.foodUsed)} · Erzeugung ${compactMoney(meta.stats.foodCapacity)}`;
      const hungry = meta.stats.foodUsed > 0 && meta.stats.foodUsed > meta.stats.foodCapacity + meta.stats.foodStock;
      foodStock.dataset.tone = hungry ? "bad" : "good";
      wood.textContent = compactMoney(meta.stats.woodStock ?? meta.wood ?? 0);
      woodStock.textContent = `Abbau +${compactMoney(meta.stats.woodCapacity ?? 0)}`;
      woodStock.dataset.tone = (meta.stats.woodStock ?? meta.wood ?? 0) <= 6 ? "bad" : "good";
      steel.textContent = compactMoney(meta.stats.steelStock ?? meta.steel ?? 0);
      steelStock.textContent = `Erz ${compactMoney(meta.stats.oreStock ?? meta.ore ?? 0)} · Abbau ${compactMoney(meta.stats.oreCapacity ?? 0)}`;
      steelStock.dataset.tone = (meta.stats.steelStock ?? 0) <= 0 && (meta.stats.oreCapacity ?? 0) <= 0 ? "" : "good";
      traffic.textContent = `${meta.stats.traffic}`;
      werte.setSupply("power", meta.stats.powerUsed, meta.stats.powerCapacity);
      paintPower(meta.stats.powerCapacity, meta.stats.powerUsed);
      werte.setSupply("water", meta.stats.waterUsed, meta.stats.waterCapacity);
      werte.setFlags(cityFlags(meta, hungry));
      paintDemand("r", meta.demand.residential);
      paintDemand("c", meta.demand.commercial);
      paintDemand("i", meta.demand.industrial);
      const title = cityTitle(meta.stats.population);
      rank.textContent = title.name;
      rank.title = title.next ? `${title.name} · noch ${money.format(title.left)} bis ${title.next}` : title.name;
      const relaxed = meta.relaxed === true;
      document.body.dataset.relaxed = relaxed ? "on" : "off";
      syncingRelaxed = true;
      optRelaxed.checked = relaxed;
      syncingRelaxed = false;
      optRelaxedRow.hidden = levelMode;
      if (levelMode) return;
      if (relaxed) {
        quest.hidden = true;
        seenGoals = meta.goals ?? 0;
        return;
      }
      const goals = meta.goals ?? 0;
      // The rank once reached counts: with people moving in and out the banner jumped back and forth
      const reached = Math.max(meta.progress?.rank ?? 0, rankFor(meta.stats.population));
      // Everything done: the banner is gone for good
      quest.hidden = currentGoal(goals) === null && !RANKS[reached + 1];
      const done = GOALS.filter((goal) => (goals & goal.bit) !== 0).length;
      const goal = currentGoal(goals);
      briefGoals.hidden = true;
      briefTime.hidden = true;
      briefRetry.hidden = true;
      briefStep = goal ? step?.(goal.bit) ?? null : null;
      briefGo.hidden = !briefStep;
      if (briefStep && briefGo.textContent !== briefStep.label) briefGo.textContent = briefStep.label;
      if (goal) {
        briefKicker.textContent = `Auftrag ${done + 1}/${GOALS.length}`;
        briefTitle.textContent = goal.title;
        briefText.textContent = goal.text;
        briefPay.hidden = false;
        briefPay.textContent = `Belohnung +${money.format(goal.reward)} €`;
        const live = progress?.(goal.bit) ?? { ratio: 0, label: "" };
        paintQuest({
          key: `goal:${goal.bit}`,
          kicker: `Auftrag ${done + 1}/${GOALS.length}`,
          title: goal.title,
          text: goal.text,
          pay: `+${money.format(goal.reward)} €`,
          ratio: live.ratio,
          count: live.label,
          mini: `${done + 1}/${GOALS.length}`,
        });
      } else if (RANKS[reached + 1]) {
        // 0.140: after the 12 jobs the banner keeps a direction — the next city rank (its reward and perk).
        const population = meta.stats.population;
        const next = RANKS[reached + 1];
        briefKicker.textContent = "Aufträge erledigt · Ausbau";
        briefTitle.textContent = `Nächster Rang: ${next.name}`;
        briefText.textContent = `Bring die Stadt auf ${money.format(next.at)} Einwohner. ${next.perk} Tagesaufgaben und Bestellungen bringen zusätzlich Geld.`;
        briefPay.hidden = false;
        briefPay.textContent = `Belohnung +${money.format(next.reward)} €`;
        paintQuest({
          key: `rank:${next.name}`,
          kicker: "Ausbau",
          title: `Rang ${next.name}`,
          text: `${money.format(next.at)} Einwohner`,
          pay: `+${money.format(next.reward)} €`,
          ratio: Math.min(1, population / next.at),
          count: `${money.format(population)}/${money.format(next.at)}`,
          mini: "Rang",
        });
      } else {
        briefKicker.textContent = `Aufträge ${GOALS.length}/${GOALS.length}`;
        briefTitle.textContent = "Die Stadt steht";
        briefText.textContent = "Metropole erreicht, alle Aufträge bezahlt. Tagesaufgaben, Bestellungen, Erlebnispark und Meer bringen weiter Geld.";
        briefPay.hidden = true;
        paintQuest({
          key: "goal:done",
          kicker: `Aufträge ${GOALS.length}/${GOALS.length}`,
          title: "Die Stadt steht",
          text: "Alle Aufträge sind bezahlt. Bau weiter, worauf du Lust hast.",
          pay: "",
          ratio: 1,
          count: "fertig",
          mini: "✓",
        });
      }
      const previous = seenGoals;
      if (previous !== null && goals !== previous) {
        const fresh = GOALS.filter((entry) => (goals & entry.bit) !== 0 && (previous & entry.bit) === 0);
        if (fresh.length > 0) {
          const pay = fresh.reduce((sum, entry) => sum + entry.reward, 0);
          celebrate({
            kicker: fresh.length === 1 ? "Auftrag erledigt" : `${fresh.length} Aufträge erledigt`,
            title: fresh.length === 1 ? fresh[0].title : fresh.map((entry) => entry.title).join(" · "),
            pay: `Belohnung +${money.format(pay)} €`,
            next: goal ? `Neuer Auftrag: ${goal.title} – ${goal.text}` : "Alle Aufträge geschafft. Die Stadt steht!",
          });
          flashQuest("done");
          funds.classList.remove("pulse-good", "pulse-bad");
          void funds.offsetWidth;
          funds.classList.add("pulse-good");
          window.clearTimeout(fundsPulseTimer);
          fundsPulseTimer = window.setTimeout(() => funds.classList.remove("pulse-good", "pulse-bad"), 700);
        }
      }
      seenGoals = goals;
    },
    pulseFunds(tone = "good") {
      funds.classList.remove("pulse-good", "pulse-bad");
      void funds.offsetWidth;
      funds.classList.add(tone === "bad" ? "pulse-bad" : "pulse-good");
      window.clearTimeout(fundsPulseTimer);
      fundsPulseTimer = window.setTimeout(() => funds.classList.remove("pulse-good", "pulse-bad"), 700);
    },
    setStatus(text) { status.textContent = text; },
    flashStatus(text) {
      status.textContent = text;
      document.body.dataset.flash = "on";
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => delete document.body.dataset.flash, 2600);
    },
    setHint(text) { hint.textContent = text; },
    setMode(text) { mode.textContent = text; },
    setPlayers(text) { players.textContent = text; },
    setJoined(joined) { leave.hidden = !joined; },
    setLobby(open) {
      // 0.138: reopening starts at the top, so the close button is never scrolled out of reach.
      if (open && lobby.hidden) lobby.querySelector(".lobby-sheet")?.scrollTo({ top: 0 });
      lobby.hidden = !open;
      document.body.dataset.lobby = open ? "open" : "closed";
      if (!open) paintLobbyLoading(false);
    },
    setLobbyLoading(busy, message, key) {
      if (!busy && message) {
        lobbyError.textContent = message;
        lobbyError.hidden = false;
      }
      paintLobbyLoading(busy, busy ? (message || "Lädt…") : undefined, key);
    },
    setLobbyStage(stage) {
      const profiles = stage === "profiles";
      profileStage.hidden = !profiles;
      homeStage.hidden = profiles;
      if (profiles) lobbyTitle.textContent = "Wer spielt?";
      else paintLobbyHomeTab(lobbyHomeTab);
    },
    setLobbyHomeTab(tab) {
      paintLobbyHomeTab(tab);
    },
    setProfiles(profiles, activeId, open) {
      if (open) lastOpen = open;
      const here = new Set(profiles.map((profile) => profile.id));
      const others = lastOpen.flatMap((entry) => {
        const profile = entry.profile as unknown as PlayerProfile;
        return isProfile(profile) && !here.has(profile.id) ? [{ profile, entry: entry as OpenProfile | null }] : [];
      });
      lastProfiles = profiles;
      lastActiveProfileId = activeId;
      profileNewBtn.disabled = profiles.length >= MAX_PROFILES;
      profileNewBtn.title = profiles.length >= MAX_PROFILES ? `Höchstens ${MAX_PROFILES} Profile pro Gerät` : "Neues Profil erstellen";
      const openById = new Map(lastOpen.map((e) => [(e.profile as unknown as PlayerProfile)?.id, e]));
      const cards: HTMLElement[] = [...profiles.map((profile) => ({ profile, entry: null as OpenProfile | null })), ...others].map(({ profile, entry }) => {
        const isActive = profile.id === activeId;
        const stats = entry ? openProfileStats(entry, profile) : profileStats(localStorage, profile);
        const badge = profileLevelBadgeFromStats(stats);
        const avatarCfg = profileAvatar(profile);
        const portraitUrl = renderAvatarPortrait(avatarCfg);
        const card = document.createElement("button");
        card.type = "button";
        card.className = isActive ? "profile-card ticket-card active" : "profile-card ticket-card";
        card.dataset.tier = badge.tier;
        card.setAttribute("aria-label", `Profil ${profile.name}, ${badge.shortLabel} ${badge.tierLabel}`);
        card.style.setProperty("--ticket-accent", profile.color);
        const body = document.createElement("span");
        body.className = "ticket-body";
        const avatar = document.createElement("span");
        avatar.className = "profile-avatar";
        avatar.dataset.tier = badge.tier;
        const img = document.createElement("img");
        img.className = "profile-avatar-img";
        img.src = portraitUrl;
        img.alt = "";
        avatar.append(img);
        const label = document.createElement("b");
        label.className = "profile-name";
        label.textContent = profile.name;
        const lvl = document.createElement("span");
        lvl.className = "profile-level-badge";
        lvl.dataset.tier = badge.tier;
        lvl.innerHTML = `${tierEmblemSvg(badge.tier)}<span>${badge.shortLabel}</span>`;
        const tag = document.createElement("small");
        tag.className = "ticket-tag";
        const towns = Math.max(entry?.cities ?? 0, openById.get(profile.id)?.cities ?? 0, stats.cities ?? 0);
        tag.textContent = isActive ? "Zuletzt gespielt" : towns > 0 ? `${towns} ${towns === 1 ? "Stadt" : "Städte"}` : "Noch keine Stadt";
        body.append(avatar, label, lvl, tag);
        card.append(body);
        card.addEventListener("click", () => {
          if (!entry) return events.onPickProfile(profile.id);
          card.disabled = true;
          void events.onOpenProfile(entry.key).then((problem) => {
            card.disabled = false;
            profileError.textContent = problem ?? "";
            profileError.hidden = !problem;
          });
        });

        const wrap = document.createElement("div");
        wrap.className = "profile-card-wrap";
        if (entry) {
          wrap.append(card);
          return wrap;
        }
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "profile-delete-btn";
        delBtn.setAttribute("aria-label", `Profil ${profile.name} löschen`);
        delBtn.title = `Profil ${profile.name} löschen`;
        delBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>';
        delBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openProfileDeleteConfirm(profile);
        });
        wrap.append(card, delBtn);
        return wrap;
      });
      profileGrid.replaceChildren(...cards);
      // Opened by itself because nobody was there yet: close it once there is somebody to pick
      if (cards.length > 0 && formBySelf && !profileName.value) profileForm.hidden = true;
      formBySelf = cards.length === 0;
      if (cards.length === 0) {
        profileForm.hidden = false;
        profileName.focus();
      }
      const current = profiles.find((entry) => entry.id === activeId) ?? null;
      if (current) {
        const currentUrl = renderAvatarPortrait(profileAvatar(current));
        const chipImg = document.createElement("img");
        chipImg.className = "profile-avatar-img";
        chipImg.src = currentUrl;
        chipImg.alt = "";
        profileChipAvatar.style.background = current.color;
        profileChipAvatar.replaceChildren(chipImg);
        profileChipLabel.textContent = current.name;
      }
    },
    setCloud(status) {
      const line = required("#profile-cloud-state");
      line.dataset.state = status;
      line.textContent = {
        ok: "Alles ist auf dem Server gesichert.",
        busy: "Wird mit dem Server abgeglichen …",
        offline: "Gerade nur auf diesem Gerät gesichert. Der Abgleich folgt, sobald der Server antwortet.",
        full: "Auf diesem Gerät ist kein Platz mehr für alle Städte. Lösche hier eine, die du nicht brauchst.",
      }[status];
    },
    setProfileStats(stats) {
      if (!stats) {
        profileStatsEl.replaceChildren();
        return;
      }
      const created = (() => {
        const at = Date.parse(stats.createdAt);
        if (!Number.isFinite(at)) return "—";
        return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric" }).format(at);
      })();
      const rows: [string, string][] = [
        ["Städte", String(stats.cities)],
        ["Einwohner gesamt", stats.population.toLocaleString("de-DE")],
        ["Kasse gesamt", `${moneyShort.format(stats.funds)} €`],
        ["Level-Fortschritt", `${stats.levelsCleared}/${stats.levelCount} geschafft`],
        ["Nächstes Level", stats.levelUnlocked > stats.levelCount ? "Kampagne fertig" : `Level ${Math.min(stats.levelUnlocked, stats.levelCount)}`],
        ["Profil seit", created],
      ];
      if (stats.biggestCity) rows.splice(2, 0, ["Größte Stadt", stats.biggestCity]);
      profileStatsEl.replaceChildren(...rows.map(([label, value]) => {
        const row = document.createElement("div");
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }));
    },
    setProfileError(text) {
      profileError.textContent = text;
      profileError.hidden = !text;
      if (text) profileForm.hidden = false;
    },
    setHost(text) { if (host) host.textContent = text; },
    setSaveNote(text) { required("#save-note").textContent = text; },
    showSaveToast(text = "Stadt gespeichert") {
      saveToast.textContent = text;
      saveToast.hidden = false;
      saveToast.classList.remove("pop");
      void saveToast.offsetWidth;
      saveToast.classList.add("pop");
      window.clearTimeout(saveToastTimer);
      saveToastTimer = window.setTimeout(() => {
        saveToast.hidden = true;
        saveToast.classList.remove("pop");
      }, 2800);
    },
    setContinueVisible(visible) { requiredButton("#solo-continue").hidden = !visible; },
    setLobbyBackVisible(visible) {
      requiredButton("#lobby-back").hidden = !visible;
      requiredButton("#lobby-close").hidden = !visible;
      lobbyLocked = !visible;
    },
    setLevelUnlock(unlocked, current = null) {
      const openId = Math.min(Math.max(1, unlocked), LEVELS.length);
      levelProgress.textContent = `Level ${openId}/${LEVELS.length}`;
      for (const card of levelGrid.querySelectorAll<HTMLElement>(".level-card")) {
        const id = Number(card.dataset.level);
        const def = LEVELS.find((entry) => entry.id === id);
        const locked = id > Math.min(unlocked, LEVELS.length);
        const cleared = id < unlocked;
        card.classList.toggle("locked", locked);
        card.classList.toggle("cleared", cleared);
        card.classList.toggle("current", current === id);
        for (const button of card.querySelectorAll("button")) button.disabled = locked;
        const play = card.querySelector<HTMLButtonElement>("button[data-level]:not(.coop)");
        if (play) {
          const title = document.createElement("b");
          title.textContent = `Level ${id}`;
          const label = document.createElement("span");
          label.textContent = locked ? "Gesperrt" : (def?.title ?? "");
          play.replaceChildren(title, label);
        }
      }
    },
    setPlayKind(kind) {
      levelMode = kind === "level";
      document.body.dataset.play = kind;
      if (!levelMode) quest.classList.remove("late");
      briefGoals.hidden = !levelMode;
      briefTime.hidden = true;
      briefRetry.hidden = !levelMode;
      if (levelMode) briefGo.hidden = true;
      if (levelMode) briefPay.hidden = true;
    },
    setLevelBrief(status) {
      if (!status) return;
      levelMode = true;
      document.body.dataset.play = "level";
      const done = status.objectives.filter((entry) => entry.done).length;
      briefKicker.textContent = `Level ${status.level.id}/${LEVELS.length} · ${done}/${status.objectives.length}`;
      briefTitle.textContent = status.level.title;
      briefText.textContent = status.level.blurb;
      briefPay.hidden = true;
      briefRetry.hidden = false;
      briefGoals.hidden = false;
      briefGoals.replaceChildren(...status.objectives.map((entry) => {
        const row = document.createElement("li");
        row.className = entry.done ? "done" : "";
        const label = document.createElement("b");
        label.textContent = entry.done ? `✓ ${entry.text}` : entry.text;
        const value = document.createElement("span");
        value.textContent = `${money.format(entry.current)}/${money.format(entry.target)}`;
        row.append(label, value);
        return row;
      }));
      const open = status.objectives.find((entry) => !entry.done);
      const clock = status.remainingSeconds === null ? "" : `Zeit ${formatClock(status.remainingSeconds)}`;
      if (status.remainingSeconds === null) {
        briefTime.hidden = true;
      } else {
        briefTime.hidden = false;
        briefTime.textContent = clock;
        briefTime.classList.toggle("late", status.remainingSeconds <= 60);
      }
      quest.classList.toggle("late", status.remainingSeconds !== null && status.remainingSeconds <= 60);
      paintQuest({
        key: `level:${status.level.id}:${open?.text ?? "done"}`,
        kicker: `Level ${status.level.id} · Ziel ${Math.min(done + 1, status.objectives.length)}/${status.objectives.length}`,
        title: open ? open.text : status.level.title,
        text: status.level.blurb,
        pay: clock,
        ratio: open ? open.current / Math.max(1, open.target) : 1,
        count: open ? `${money.format(Math.min(open.current, open.target))}/${money.format(open.target)}` : "fertig",
        mini: `${done}/${status.objectives.length}`,
      });
      if (seenLevelDone !== null && done > seenLevelDone && !status.won) {
        const finished = status.objectives.filter((entry) => entry.done).map((entry) => entry.text);
        celebrate({
          kicker: "Ziel erreicht",
          title: finished[finished.length - 1] ?? status.level.title,
          pay: "",
          next: open ? `Nächstes Ziel: ${open.text}` : "",
        });
        flashQuest("done");
      }
      seenLevelDone = done;
    },
    setMission(summary) { mission.textContent = summary; },
    setBriefOpen(open) {
      document.body.dataset.brief = open ? "open" : "closed";
      brief.hidden = !open;
      questMain.setAttribute("aria-expanded", String(open));
    },
    setRoster(players, note) {
      rosterNote.textContent = note;
      rosterList.replaceChildren(...players.map((player) => {
        const row = document.createElement("div");
        row.className = "roster-row";
        const copy = document.createElement("div");
        const who = document.createElement("b");
        who.textContent = player.self ? `${player.name} (du)` : player.name;
        const state = document.createElement("span");
        state.textContent = player.doing
          ? player.doing
          : player.present ? "verbunden" : "nicht da";
        copy.append(who, state);
        row.append(copy);
        if (!player.self) {
          const look = document.createElement("button");
          look.type = "button";
          look.textContent = "Anschauen";
          look.addEventListener("click", () => events.onFocusPlayer(player.id));
          const follow = document.createElement("button");
          follow.type = "button";
          follow.className = "roster-follow";
          follow.textContent = player.following ? "Folgst du" : "Folgen";
          follow.setAttribute("aria-pressed", String(Boolean(player.following)));
          follow.addEventListener("click", () => events.onFollowPlayer(player.id));
          row.append(look, follow);
        }
        return row;
      }));
    },
    setAway(friends) {
      const stamp = friends.map((friend) => friend.name + lastPlayedText(friend)).join("|");
      if (stamp === awayStamp) return;
      awayStamp = stamp;
      for (const box of awayBoxes) {
        box.hidden = friends.length === 0;
        box.replaceChildren(Object.assign(document.createElement("h3"), { textContent: "Zuletzt gespielt" }), ...friends.map((friend) => {
        const row = document.createElement("p");
        row.append(Object.assign(document.createElement("b"), { textContent: friend.name }), Object.assign(document.createElement("span"), { textContent: lastPlayedText(friend) }));
        return row;
      }));
      }
    },
    setRosterOpen(open) {
      roster.hidden = !open;
      document.body.dataset.roster = open ? "on" : "off";
    },
    setChatOpen(open) {
      chat.hidden = !open;
      document.body.dataset.chat = open ? "on" : "off";
      if (open) {
        chatLog.scrollTop = chatLog.scrollHeight;
        if (!isCompactHud()) chatInput.focus();
      }
    },
    setMenuOpen(open) {
      menuOpen = open;
      paintMenu();
    },
    setDemandOpen(open) {
      demandOpen = open;
      paintDemandOpen();
    },
    setChatMessages(messages, selfId) {
      const slack = 48;
      const stick = chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight <= slack;
      chatLog.replaceChildren(...messages.map((message) => {
        const row = document.createElement("div");
        row.className = message.playerId === selfId ? "chat-row self" : "chat-row";
        const who = document.createElement("b");
        who.textContent = message.playerId === selfId ? `${message.name} (du)` : message.name;
        const body = document.createElement("p");
        body.textContent = message.text;
        row.append(who, body);
        return row;
      }));
      if (stick) chatLog.scrollTop = chatLog.scrollHeight;
    },
    setChatUnread(count) {
      const unread = count > 0;
      chatBadge.hidden = !unread;
      chatBadge.textContent = unread ? String(count) : "";
      openChat.classList.toggle("unread", unread);
    },
    setChatEnabled(enabled, note) {
      chatNote.textContent = note;
      chatNote.hidden = false;
      chatInput.disabled = !enabled;
      chatSend.disabled = !enabled;
      chatInput.placeholder = enabled ? "Nachricht" : "Nur im Koop";
    },
    setOverlays(overlays) {
      for (const key of ["zones", "power", "water", "mood", "services", "logistics", "contour", "wind", "surf", "traffic"] as const) {
        const el = document.querySelector<HTMLInputElement>(`#ov-${key}`);
        if (el) el.checked = overlays[key];
      }
      const mode = overlayCycleMode(overlays);
      toggleOverlayHud.dataset.overlay = mode;
      powerNetOn = mode === "power";
      markPower.setAttribute("aria-pressed", String(powerNetOn));
      if (!powerPanel.hidden) renderPowerPanel(true);
      const labels = {
        off: "Aus",
        zones: "Zonen",
        power: "Strom",
        water: "Wasser",
        mood: "Stimmung",
        services: "Dienste",
        logistics: "Logistik",
        contour: "Höhen",
        wind: "Wind",
        surf: "Wellen",
        traffic: "Verkehr",
      } as const;
      overlayHudLabel.textContent = mode === "off" ? "Ansicht" : labels[mode];
      toggleOverlayHud.setAttribute("aria-label", `Ansicht: ${labels[mode]}`);
      toggleOverlayHud.title = "Tippen: Ansicht wechseln · Gedrückt halten: alle Ansichten";
      if (overlayPicker) {
        for (const btn of overlayPicker.querySelectorAll<HTMLButtonElement>(".ov-pick-btn[data-ov]")) {
          const on = btn.dataset.ov === mode;
          btn.classList.toggle("active", on);
          btn.setAttribute("aria-checked", String(on));
        }
      }
      renderOverlayLegend(overlays, (key, enabled) => events.onOverlay(key, enabled));
    },
    setQuality(preset) {
      if (gfx) gfx.value = preset;
    },
    setDemoBuddy(on) {
      syncingDemoBuddy = true;
      optDemoBuddy.checked = on;
      syncingDemoBuddy = false;
    },
    toolLock: (tool) => buildMenu.lockOf(tool),
    setLockedTools(locks) {
      buildMenu.setLocked(locks);
    },
    setBuildUnlock(rank, levelMode = false) {
      buildMenu.setUnlock(rank, levelMode);
    },
    selectBuildCategory(index) {
      if (!menuOpen) {
        menuOpen = true;
        paintMenu();
        events.onCompactPanel("menu");
        buildMenu.selectCategory(index);
        if (!buildMenu.paletteOpen()) buildMenu.selectCategory(index);
        return;
      }
      buildMenu.selectCategory(index);
    },
    paletteTool(key) {
      return menuOpen ? buildMenu.paletteTool(key) : null;
    },
    closeOverlays() {
      let closed = false;
      if (!powerPanel.hidden) {
        closePowerPanel();
        closed = true;
      }
      if (!notes.hidden) {
        paintNotes(false);
        closed = true;
      }
      if (!lobby.hidden && !lobbyLocked) {
        lobby.hidden = true;
        closed = true;
      }
      return closed;
    },
    clearToast() {
      toast.hidden = true;
      window.clearTimeout(toastTimer);
    },
    setPanMode(on) {
      togglePan.classList.toggle("active", on);
      togglePan.setAttribute("aria-pressed", String(on));
      togglePanHud.classList.toggle("active", on);
      togglePanHud.setAttribute("aria-pressed", String(on));
      document.body.dataset.pan = on ? "on" : "off";
    },
    setOrbitMode(on) {
      toggleOrbit.classList.toggle("active", on);
      toggleOrbit.setAttribute("aria-pressed", String(on));
      document.body.dataset.orbit = on ? "on" : "off";
    },
    setBuildCursor(view) {
      if (!view) {
        buildCursor.hidden = true;
        document.body.dataset.build = "off";
        return;
      }
      document.body.dataset.build = "on";
      buildCursor.hidden = false;
      buildCursor.dataset.kind = view.kind ?? "build";
      buildCursorTool.textContent = view.label;
      buildCursorHint.textContent = view.hint ?? (matchMedia("(pointer: coarse)").matches ? "Ziehen baut" : "Doppelklick beendet");
      buildCursorTurn.hidden = !view.turns;
      buildCursor.style.setProperty("--bx", `${Math.round(view.x)}px`);
      buildCursor.style.setProperty("--by", `${Math.round(view.y)}px`);
    },
    setPeerCursors(cursors) {
      const existing = new Map(
        [...peerCursors.children].map((node) => [(node as HTMLElement).dataset.id ?? "", node as HTMLElement]),
      );
      const kept = new Set<string>();
      for (const cursor of cursors) {
        kept.add(cursor.id);
        let mark = existing.get(cursor.id);
        if (!mark) {
          mark = document.createElement("div");
          mark.className = "peer-cursor";
          mark.dataset.id = cursor.id;
          mark.append(document.createElement("i"), document.createElement("b"), document.createElement("em"));
          peerCursors.append(mark);
        }
        mark.style.left = `${Math.round(cursor.x)}px`;
        mark.style.top = `${Math.round(cursor.y)}px`;
        const label = mark.querySelector("b");
        if (label) label.textContent = cursor.name;
        const doing = mark.querySelector("em");
        if (doing) {
          doing.textContent = cursor.doing ?? "";
          doing.hidden = !cursor.doing;
        }
      }
      for (const [id, node] of existing) {
        if (!kept.has(id)) node.remove();
      }
    },
    setPeerDoing(lines) {
      if (lines.length === 0) {
        peerDoing.hidden = true;
        peerDoing.replaceChildren();
        return;
      }
      peerDoing.hidden = false;
      peerDoing.replaceChildren(...lines.map((line) => {
        const row = document.createElement("div");
        const who = document.createElement("b");
        who.textContent = line.name;
        const what = document.createElement("span");
        what.textContent = line.doing;
        row.append(who, what);
        return row;
      }));
    },
    setInspecting(open) { document.body.dataset.inspect = open ? "on" : "off"; },
    showNameGate(open, preset = "") {
      nameGate.hidden = !open;
      gateError.hidden = true;
      gateError.textContent = "";
      if (open && preset) gateName.value = preset;
      if (open) gateName.focus();
    },
    setGateError(text) {
      gateError.textContent = text;
      gateError.hidden = !text;
    },
    setPlayerName(value) {
      name.value = value;
      gateName.value = value;
    },
    setRoomName(value) {
      room.value = value;
      paintRoomHint();
    },
    showLevelEnd(view) {
      levelEnd.hidden = false;
      levelEndSheet.classList.toggle("fail", !view.won);
      levelEndSheet.classList.remove("enter");
      void levelEndSheet.offsetWidth;
      levelEndSheet.classList.add("enter");
      required("#level-end-kicker").textContent = view.won ? "Level-Modus" : "Nicht geschafft";
      required("#level-end-title").textContent = view.won ? "Level geschafft" : view.title;
      required("#level-end-text").textContent = view.text;
      requiredButton("#level-end-next").hidden = !view.won || !view.next;
    },
    hideLevelEnd() {
      levelEnd.hidden = true;
      levelEndSheet.classList.remove("enter");
    },
    setLobbyPlayers(entries) {
      if (!playersList || !playersNote) return;
      const stamp = entries.map((entry) => `${entry.name}:${entry.online ? "1" : "0"}:${entry.city ?? ""}:${entry.code ?? ""}:${entry.players ?? 0}:${entry.self ? "1" : "0"}`).join("|");
      if (stamp === playersStamp && playersList.childElementCount > 0) return;
      playersStamp = stamp;
      const onlineCount = entries.filter((entry) => entry.online).length;
      playersNote.textContent = onlineCount > 0
        ? onlineCount === 1
          ? "1 Spieler ist online — oben in Grün."
          : `${onlineCount} Spieler sind online — oben in Grün.`
        : "Gerade ist niemand online.";
      if (entries.length === 0) {
        playersList.replaceChildren(roomsEmpty(
          "Noch keine Spieler",
          "Sobald jemand online ist oder du Profile anlegst, erscheinen sie hier.",
        ));
        return;
      }
      playersList.replaceChildren(...entries.map((entry) => lobbyPlayerRow(entry, (code) => {
        room.value = code;
        events.onOpenCoop(code);
      })));
    },
    setRooms(entries) {
      const stamp = entries.map((entry) => `${entry.code}:${entry.players}:${entry.population}:${compactMoney(entry.funds)}:${entry.players > 0 ? "" : entry.savedAt ?? ""}:${entry.thumb?.slice(-16) ?? ""}:${(entry.hosts ?? []).join(",")}`).join("|");
      if (roomsBusy) return;
      if (stamp === roomsStamp && cityGrid.childElementCount > 0) return;
      // Nicht unter dem Finger neu aufbauen, sonst geht das Tippen auf „Beitreten“ ins Leere. Die nächste Abfrage holt es nach.
      if (cityGrid.childElementCount > 0 && (lobbyPointerDown || performance.now() - lobbyTouchedAt < 700)) return;
      roomsStamp = stamp;
      const live = entries.filter((entry) => entry.players > 0);
      // Ready-made towns have their own cards further down
      const saved = entries.filter((entry) => entry.players === 0 && !readyTown(entry.code));
      for (const town of SHOW_TOWNS) {
        const reset = townGrid.querySelector<HTMLElement>(`[data-reset="${town.id}"]`);
        const code = showTownCode(town);
        if (reset) reset.hidden = !entries.some((entry) => entry.code === code && entry.players === 0);
      }
      liveBlock.hidden = live.length === 0;
      liveHeading.textContent = live.length === 1 ? "Jetzt online" : `Jetzt online (${live.length})`;
      liveNote.textContent = live.some((entry) => entry.players < ROOM_MAX_PLAYERS)
        ? "Tippe auf eine Stadt, um dort mitzuspielen."
        : `Gerade sind alle online-Städte voll (${ROOM_MAX_PLAYERS}/${ROOM_MAX_PLAYERS}). Gleich noch einmal prüfen oder mit Raumcode beitreten.`;
      liveList.replaceChildren(...live.map((entry) => liveCityCard(entry, () => {
        room.value = entry.code;
        events.onOpenCoop(entry.code);
      })));
      const cards: HTMLElement[] = [cityNewCard(openCreatePanel)];
      if (saved.length === 0) {
        const empty = roomsEmpty(
          live.length > 0 ? "Keine weiteren Städte" : "Noch keine Stadt",
          live.length > 0
            ? "Oben siehst du Städte, in denen gerade jemand spielt. Oder starte eine neue Stadt."
            : "Tippe links auf Neue Stadt — startet sofort.",
        );
        cityGrid.replaceChildren(cards[0], empty);
        return;
      }
      for (const entry of saved) {
        cards.push(cityCard(entry, {
          onOpen: () => {
            room.value = entry.code;
            events.onOpenCoop(entry.code);
          },
          onDelete: () => events.onDelete(entry.code),
          onRestore: () => events.onRestoreBackup(entry.code),
        }));
      }
      cityGrid.replaceChildren(...cards);
    },
    inspectFromTop() {
      inspector.scrollTop = 0;
    },
    showInspect(view) {
      // 0.199: Never tear down inspector buttons mid-tap on iOS/touch — defer until pointerup.
      if (inspector.dataset.ptrDown === "on") {
        (inspector as unknown as { __deferredView?: InspectView }).__deferredView = view;
        return;
      }
      if (!inspector.dataset.ptrWired) {
        inspector.dataset.ptrWired = "on";
        inspector.addEventListener("pointerdown", () => { inspector.dataset.ptrDown = "on"; });
        const flush = () => {
          if (inspector.dataset.ptrDown !== "on") return;
          inspector.dataset.ptrDown = "off";
          const deferred = (inspector as unknown as { __deferredView?: InspectView }).__deferredView;
          if (deferred) {
            (inspector as unknown as { __deferredView?: InspectView }).__deferredView = undefined;
            window.setTimeout(() => {
              if (!inspector.hidden && inspector.dataset.ptrDown !== "on") this.showInspect(deferred);
            }, 60);
          }
        };
        inspector.addEventListener("pointerup", flush);
        inspector.addEventListener("pointercancel", flush);
        window.addEventListener("pointerup", flush);
      }
      inspector.hidden = false;
      document.body.dataset.inspect = "on";
      inspector.dataset.kind = view.kind;
      required("#insp-mark").innerHTML = mark(view.kind);
      required("#insp-kicker").textContent = view.kicker;
      required("#insp-title").textContent = view.title;

      const sigCache = ((inspector as unknown as { __sigs?: Record<string, string> }).__sigs ??= {});
      const statsSig = JSON.stringify(view.stats);
      if (sigCache.stats !== statsSig) {
        sigCache.stats = statsSig;
        stats.replaceChildren(...view.stats.map(statCard));
      }
      const famSig = JSON.stringify(view.families);
      if (sigCache.families !== famSig) {
        sigCache.families = famSig;
        families.replaceChildren(...view.families.map(familyCard));
      }
      const hiresSig = JSON.stringify([view.hires, view.hireAll ?? 0]);
      if (sigCache.hires !== hiresSig) {
        sigCache.hires = hiresSig;
        const rows = view.hires.map((hire) => hireRow(hire, () => events.onHire(hire.home, hire.slot)));
        if ((view.hireAll ?? 0) > 1) rows.unshift(hireAllButton(view.hireAll!, () => events.onHireAll()));
        hires.replaceChildren(...rows);
      }
      const trackRows = view.tracks ?? [];
      const trackSummary = view.tracksSummary ?? null;
      tracks.hidden = trackRows.length === 0 && !trackSummary;
      const tracksSig = JSON.stringify({ trackRows, trackSummary });
      if (sigCache.tracks !== tracksSig) {
        sigCache.tracks = tracksSig;
        const trackNodes: HTMLElement[] = [];
        if (trackSummary) {
          const sumEl = document.createElement("p");
          sumEl.className = "insp-tracks-summary";
          sumEl.textContent = trackRows.length === 0 ? `Alle ausgebildet · ${trackSummary}` : trackSummary;
          trackNodes.push(sumEl);
        }
        for (const row of trackRows) {
          trackNodes.push(trackRow(row, (role) => events.onTourismTrack?.(row.home, row.slot, role)));
        }
        tracks.replaceChildren(...trackNodes);
      }
      const connectSig = JSON.stringify(view.connect ?? null);
      if (sigCache.connect !== connectSig) {
        sigCache.connect = connectSig;
        inspector.querySelector("#insp-connect")?.remove();
        if (view.connect) {
          const row = document.createElement("div");
          row.id = "insp-connect";
          const text = document.createElement("span");
          text.textContent = view.connect.text;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "insp-upg-alert-btn";
          button.textContent = view.connect.label;
          button.addEventListener("click", () => events.onConnect?.());
          row.append(text, button);
          stats.before(row);
        }
      }
      let logiHost = inspector.querySelector<HTMLElement>("#insp-logistics");
      if (!logiHost) {
        logiHost = document.createElement("div");
        logiHost.id = "insp-logistics";
        stats.after(logiHost);
      }
      if (view.pisteInfo) {
        if (logiHost.nextElementSibling !== stats) stats.before(logiHost);
        logiHost.dataset.piste = "1";
      } else if (logiHost.dataset.piste) {
        stats.after(logiHost);
        delete logiHost.dataset.piste;
      }
      const logiSig = JSON.stringify({
        supplyLine: view.supplyLine ?? null,
        logistics: view.logistics ?? null,
        truck: view.truck ?? null,
        construction: view.construction ?? null,
        houseUpgrades: view.houseUpgrades ?? null,
        airportFlight: view.airportFlight ?? null,
        mineEnter: view.mineEnter ?? null,
        harborSea: view.harborSea ?? null,
        retailPrice: view.retailPrice ?? null,
        cityPolitics: view.cityPolitics ?? null,
        pisteInfo: view.pisteInfo ?? null,
        skiResort: view.skiResort ? { ...view.skiResort, style: undefined } : null,
        snowCannon: view.snowCannon ?? null,
        funpark: view.funpark ?? null,
        skatepark: view.skatepark ?? null,
        seaworld: view.seaworld ?? null,
        dwelling: view.dwelling ?? null,
      });
      if (sigCache.logi !== logiSig) {
        sigCache.logi = logiSig;
        const logiNodes: HTMLElement[] = [];
        if (view.supplyLine) {
          logiNodes.push(supplyChainBanner(view.supplyLine.text, view.supplyLine.boosted));
        }
        if (view.logistics) {
          logiNodes.push(
            logisticsDepotPanel(
              view.logistics,
              (act) => events.onLogistics?.(act),
              (id) => events.onSelectTruck?.(id),
              (cell) => events.onFocusDepot?.(cell),
            ),
          );
        }
        if (view.truck) {
          logiNodes.push(
            truckDetailPanel(
              view.truck,
              (id) => events.onFollowTruck?.(id),
              (cell) => events.onFocusDepot?.(cell),
            ),
          );
        }
        if (view.construction) {
          logiNodes.push(
            constructionCompanyPanel(
              view.construction,
              (act) => events.onConstruction?.(act),
              (cell) => events.onFocusCell?.(cell),
            ),
          );
        }
        if (view.houseUpgrades) {
          logiNodes.push(
            houseUpgradesPanel(
              view.houseUpgrades,
              (upg) => events.onHouseUpgrade?.(upg),
              () => events.onSelectConstructionTool?.(),
              (cell) => events.onFocusCell?.(cell),
            ),
          );
        }
        if (view.airportFlight) {
          const af = view.airportFlight;
          logiNodes.push(
            airportFlightPanel(af.hasPark, (kind) => events.onStartPlaneFlight?.(kind, af.cell)),
          );
        }
        if (view.mineEnter) {
          const me = view.mineEnter;
          logiNodes.push(
            mineEnterPanel(me.summary, me.workers, () => events.onEnterMine?.(me.cell)),
          );
        }
        if (view.harborSea) {
          const hs = view.harborSea;
          logiNodes.push(
            harborSeaPanel(
              hs.boats,
              hs.firstBoatId,
              (id) => events.onSelectHarborBoat?.(id),
              (role) => events.onStartWakeboarding?.(hs.cell, role),
              () => events.onStartSurfing?.(hs.cell),
            ),
          );
        }
        if (view.retailPrice) {
          logiNodes.push(retailPricePanel(view.retailPrice, (tier) => events.onRetailPrice?.(tier)));
        }
        if (view.skiResort) {
          const sr = view.skiResort;
          if (sr.bar) logiNodes.push(skiBarPanel(sr.bar.treat, (id) => events.onSkiTreat?.(id)));
          if (sr.rental) logiNodes.push(rentalPanel());
          logiNodes.push(
            skiResortPanel(
              sr.snowDepthCm,
              () => events.onStartSnowboarding?.(sr.cell, false),
              () => events.onStartSnowboarding?.(sr.cell, true),
              sr.queue,
              () => events.onEnterSummitRestaurant?.(sr.cell),
            ),
          );
          if (sr.light) {
            const runs = sr.runs ?? 1;
            const row = document.createElement("div");
            row.className = "lift-runs";
            const add = (text: string, act: () => void): void => {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "fp-snap";
              button.textContent = text;
              button.addEventListener("click", act);
              row.append(button);
            };
            logiNodes.push(row);
            // The big button rides the first run, the others follow here
            for (let run = 1; run < runs; run += 1) add(`Piste ${run + 1} fahren`, () => events.onStartSnowboarding?.(sr.cell, false, run));
            if (runs <= MORE_RUNS) add("Neue Piste", () => events.onShapeRun?.(sr.cell, runs));
            add(runs > 1 ? "Pisten formen" : "Piste formen", () => events.onShapeRun?.(sr.cell));
            add("Lift bearbeiten", () => events.onEditLift?.(sr.cell));
          }
          if (sr.light) logiNodes.push(liftLightPanel(sr.light, () => events.onLiftLight?.(sr.cell)));
          if (sr.system.total > 0) logiNodes.push(snowSystemPanel(sr.system, null, () => {}, (mode) => events.onAllSnowCannons?.(mode)));
        }
        if (view.pisteInfo) {
          const pi = view.pisteInfo;
          const box = document.createElement("div");
          box.className = "sk-park";
          const mkRename = (label: string, val: string, onSave: (v: string) => void) => {
            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;gap:6px;align-items:center;margin:4px 0;";
            wrap.className = "piste-rename";
            const inp = document.createElement("input");
            inp.type = "text";
            inp.maxLength = label === "Liftname" ? 20 : 28;
            inp.value = val;
            inp.placeholder = label;
            inp.setAttribute("aria-label", label);
            inp.title = label;
            inp.style.cssText = "flex:1;min-width:0;padding:5px 8px;border-radius:8px;border:1px solid rgba(40,44,52,.22);background:#fffaf0;color:#222;font:inherit;font-size:13px;";
            const ok = document.createElement("button");
            ok.type = "button";
            ok.className = "fp-snap";
            ok.textContent = "Umbenennen";
            ok.addEventListener("click", () => onSave(inp.value.trim()));
            wrap.append(inp, ok);
            return wrap;
          };
          const acts = document.createElement("div");
          acts.className = "lift-runs piste-actions";
          const addBtn = (text: string, fn: () => void) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "fp-snap";
            b.textContent = text;
            b.addEventListener("click", fn);
            acts.append(b);
          };
          addBtn("Piste fahren", () => events.onStartSnowboarding?.(pi.liftCell, false, pi.runIndex));
          addBtn("Piste formen", () => events.onShapeRun?.(pi.liftCell, pi.runIndex));
          addBtn("Lift öffnen", () => events.onOpenLift?.(pi.liftCell));
          const park = document.createElement("div");
          park.className = "piste-funpark";
          const parkTitle = document.createElement("b");
          parkTitle.textContent = "Funpark auf dieser Piste";
          const roll = document.createElement("button");
          roll.type = "button";
          roll.className = "piste-funpark-roll";
          roll.textContent = "Funpark würfeln";
          roll.title = "Rails, Kicker und Boxen zufällig verteilen. Erneut würfeln ersetzt sie.";
          roll.addEventListener("click", () => events.onPisteFunpark?.(pi.liftCell, pi.runIndex, "roll"));
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "piste-funpark-remove";
          remove.textContent = "Funpark entfernen";
          remove.addEventListener("click", () => events.onPisteFunpark?.(pi.liftCell, pi.runIndex, "remove"));
          park.append(parkTitle, roll, remove);
          box.append(
            park,
            acts,
            mkRename("Pistenname", pi.pisteName, (v) => events.onLiftStyle?.(pi.liftCell, { runIndex: pi.runIndex, runName: v })),
            mkRename("Liftname", pi.liftName, (v) => events.onLiftStyle?.(pi.liftCell, { name: v })),
          );
          logiNodes.push(box);
        }
        if (view.snowCannon) {
          const own = view.snowCannon;
          logiNodes.push(snowSystemPanel(own.system, own, (mode) => events.onSnowCannonMode?.(mode), (mode) => events.onAllSnowCannons?.(mode)));
        }
        if (view.tackleShop) {
          const shopBtn = document.createElement("button");
          shopBtn.type = "button";
          shopBtn.className = "go";
          shopBtn.textContent = "Angelladen öffnen (Köder kaufen)";
          shopBtn.addEventListener("click", () => events.onTackleShop?.("baits"));
          const listBtn = document.createElement("button");
          listBtn.type = "button";
          listBtn.className = "go";
          listBtn.style.marginTop = "6px";
          listBtn.textContent = `Fangliste & Rekorde (${view.tackleShop.species}/${view.tackleShop.maxSpecies})`;
          listBtn.addEventListener("click", () => events.onTackleShop?.("records"));
          const box = document.createElement("div");
          box.className = "sk-park";
          box.append(shopBtn, listBtn);
          logiNodes.push(box);
        }
        if (view.seaworld) {
          const go = document.createElement("button");
          go.type = "button";
          go.className = "go";
          go.textContent = "Meereswelt betreten";
          go.addEventListener("click", () => events.onSeaworld?.());
          const world = document.createElement("div");
          world.className = "sk-park";
          world.append(go);
          logiNodes.push(world);
        }
        if (!view.dwelling) inspector.querySelector("#insp-dwelling")?.remove();
        else {
          const { cell, acts } = view.dwelling;
          const home = document.createElement("div");
          home.className = "sk-park insp-own";
          for (const { act, text } of acts) {
            const go = document.createElement("button");
            go.type = "button";
            go.className = act === "enter" ? "go" : "edit";
            go.textContent = text;
            go.addEventListener("click", () => events.onDwelling?.(cell, act));
            home.append(go);
          }
          home.id = "insp-dwelling";
          inspector.querySelector("#insp-dwelling")?.remove();
          stats.before(home);
        }
        if (view.skatepark) {
          const { cell } = view.skatepark;
          const park = document.createElement("div");
          park.className = "sk-park";
          for (const [name, text, act] of [["go", "Aufs Board und losfahren", events.onSkate], ["edit", "Park umbauen", events.onSkateBuild]] as const) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = name;
            button.textContent = text;
            button.addEventListener("click", () => act?.(cell));
            park.append(button);
          }
          logiNodes.push(park);
        }
        if (view.funpark && events.onFunpark) logiNodes.push(funparkPanel(view.funpark, events.onFunpark));
        if (view.cityPolitics) {
          logiNodes.push(
            cityPoliticsPanel(
              view.cityPolitics,
              (cell) => events.onFocusCell?.(cell),
              () => events.onOpenFamilyDirectory?.(),
            ),
          );
        }
        logiHost.hidden = logiNodes.length === 0;
        logiHost.replaceChildren(...logiNodes);
      }
      // Has a place of its own: the panel above is rebuilt with every bit of snow, which would throw away a half typed name
      const lift = view.skiResort?.style ? view.skiResort : null;
      const styleSig = JSON.stringify(lift && [lift.cell, lift.style]);
      if (sigCache.liftStyle !== styleSig) {
        sigCache.liftStyle = styleSig;
        let host = inspector.querySelector<HTMLElement>("#insp-lift-style");
        if (!host) {
          host = document.createElement("div");
          host.id = "insp-lift-style";
          logiHost.after(host);
        }
        host.hidden = !lift;
        host.replaceChildren(...(lift?.style ? [liftStylePanel(lift.style, (style) => events.onLiftStyle?.(lift.cell, style))] : []));
      }
      const deals = view.trade ?? [];
      trade.hidden = deals.length === 0;
      const tradeSig = JSON.stringify(deals);
      if (sigCache.trade !== tradeSig) {
        sigCache.trade = tradeSig;
        trade.replaceChildren(...(deals.length === 0 ? [] : tradePanel(deals, (id) => events.onTrade(id), (reason) => events.onBlockedAction?.(reason))));
      }
      note.hidden = view.note === null;
      note.textContent = view.note ?? "";
      budgetWrap.hidden = view.budget === null;
      rotateBtn.hidden = !view.canRotate;
      againBtn.hidden = !events.canBuildAgain?.();
      lookBtn.hidden = !view.canLook;
      lookBtn.textContent = view.lookText ?? "Gestalten";
      gift.hidden = view.gift === null;
      if (view.gift) gift.textContent = view.gift;
      if (view.budget !== null && document.activeElement !== budget) {
        budget.value = String(view.budget);
        budgetLabel.textContent = `${view.budget}%`;
      }
    },
    hideInspect() {
      inspector.hidden = true;
      document.body.dataset.inspect = "off";
      (inspector as unknown as { __deferredView?: InspectView }).__deferredView = undefined;
      (inspector as unknown as { __sigs?: Record<string, string> }).__sigs = {};
    },
    playerName: () => name.value,
    roomName: () => room.value,
    mapGenOptions: () => islandMaker.options(),
    relaxedMode: () => mapRelaxed.checked,
    startSeason: () => islandMaker.season(),
  };
}

function statCard(stat: InspectStat): HTMLElement {
  const card = document.createElement("div");
  card.className = `insp-stat${stat.tone ? ` ${stat.tone}` : ""}`;
  card.innerHTML = `${glyph(stat.icon)}<div><span></span><b></b></div>`;
  card.querySelector("span")!.textContent = stat.label;
  card.querySelector("b")!.textContent = stat.value;
  return card;
}

function familyCard(family: InspectFamily): HTMLElement {
  const card = document.createElement("article");
  card.className = "insp-family";
  const title = document.createElement("h3");
  title.textContent = `Familie ${family.surname}`;
  card.append(title);
  if (family.cars.length > 0) {
    const cars = document.createElement("p");
    cars.className = "insp-note";
    cars.textContent = family.cars.join(" · ");
    card.append(cars);
  }
  for (const member of family.members) {
    const row = document.createElement("div");
    row.className = "insp-person";
    row.innerHTML = glyph(member.child ? "people" : "work");
    const copy = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = member.name;
    const tags = document.createElement("div");
    tags.className = "insp-tags";
    tags.append(
      tag(member.child ? "Kind" : "Erwachsen", ""),
      tag(member.education, member.education.startsWith("ohne") ? "bad" : "good"),
      tag(member.job, member.unemployed ? "bad" : ""),
      ...(member.activity ? [tag(member.activity, "act")] : []),
    );
    copy.append(name, tags);
    row.append(copy);
    card.append(row);
  }
  return card;
}

function tradePanel(deals: InspectTrade[], onTrade: (id: string) => void, onBlocked?: (reason: string) => void): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  const intro = document.createElement("p");
  intro.className = "insp-trade-intro";
  const farmPanel = deals.every((deal) => deal.id.startsWith("farm:"));
  const minePanel = deals.every((deal) => deal.id.startsWith("mine:"));
  const lumberPanel = deals.every((deal) => deal.id.startsWith("lumber:"));
  const powerPanel = deals.every((deal) => deal.id.startsWith("power:"));
  intro.textContent = powerPanel ? "Stromnetz" : farmPanel ? "Hof ausbauen" : minePanel ? "Bergwerk" : lumberPanel ? "Holzfällerhütte & Sägewerk" : "Handel";
  nodes.push(intro);
  for (const side of ["import", "export"] as const) {
    const rows = deals.filter((deal) => deal.side === side);
    if (rows.length === 0) continue;
    const block = document.createElement("section");
    block.className = `insp-trade-block ${side}`;
    const heading = document.createElement("h3");
    heading.textContent = powerPanel
      ? (side === "import" ? "Bei Strommangel" : "Bei Überschuss")
      : farmPanel
      ? (side === "import" ? "Kaufen & ausbauen" : "Umrüsten")
      : minePanel
        ? (side === "import" ? "Ausbauen & schmelzen" : "Betrieb")
      : lumberPanel
        ? (side === "import" ? "Ausbauen" : "Bauholz-Verkauf")
      : (side === "import" ? "Einkaufen" : "Verkaufen");
    block.append(heading);
    const list = document.createElement("div");
    list.className = "insp-trade-list";
    for (const deal of rows) {
      const row = document.createElement("div");
      row.className = deal.enabled ? "insp-trade-row" : "insp-trade-row locked";
      const copy = document.createElement("div");
      copy.className = "insp-trade-copy";
      const name = document.createElement("b");
      name.textContent = deal.name;
      const detail = document.createElement("span");
      detail.textContent = deal.enabled ? deal.detail : (deal.hint || deal.detail);
      copy.append(name, detail);
      if (deal.route || deal.time || deal.capacity) {
        const meta = document.createElement("div");
        meta.className = "insp-trade-meta";
        if (deal.route) meta.append(tradeChip(deal.route));
        if (deal.goods) meta.append(tradeChip(deal.goods));
        if (deal.time) meta.append(tradeChip(deal.time));
        if (deal.capacity) meta.append(tradeChip(deal.capacity));
        if (deal.profit) meta.append(tradeChip(deal.profit));
        copy.append(meta);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = deal.price;
      if (!deal.enabled) {
        button.classList.add("is-locked");
        button.setAttribute("aria-disabled", "true");
        const reason = deal.hint || deal.detail || "Derzeit nicht verfügbar.";
        button.title = reason;
        button.addEventListener("click", () => onBlocked?.(`${deal.name}: ${reason}`));
      } else {
        wireActionButton(button, `trade:${deal.id}`, () => onTrade(deal.id));
      }
      button.setAttribute("aria-label", `${side === "import" ? "Kaufen" : "Verkaufen"}: ${deal.name} für ${deal.price}`);
      row.append(copy, button);
      list.append(row);
    }
    block.append(list);
    nodes.push(block);
  }
  return nodes;
}

function supplyChainBanner(text: string, boosted: boolean): HTMLElement {
  const el = document.createElement("div");
  el.className = boosted ? "insp-supply-line boosted" : "insp-supply-line";
  el.innerHTML = `${cargoIcon("truck", 16)}<span></span>`;
  el.querySelector("span")!.textContent = text;
  return el;
}

function constructionCompanyPanel(
  info: InspectConstruction,
  onAction: (action: "hire" | "fire") => void,
  onFocusHouse: (cell: number) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-construction";

  const head = document.createElement("div");
  head.className = "insp-logi-head";
  const hint = document.createElement("span");
  hint.textContent = info.hint;
  head.append(hint);

  const actions = document.createElement("div");
  actions.className = "insp-logi-actions";
  const hireBtn = document.createElement("button");
  hireBtn.type = "button";
  hireBtn.className = "insp-logi-btn primary";
  hireBtn.dataset.action = "hire-worker";
  hireBtn.textContent = info.workers >= info.maxWorkers ? `Alle ${info.maxWorkers} Arbeiter besetzt` : `+ Bauarbeiter (${info.hireCost} €)`;
  hireBtn.disabled = !info.canHire;
  wireActionButton(hireBtn, "construction:hire", () => onAction("hire"), { durationMs: 200 });

  const fireBtn = document.createElement("button");
  fireBtn.type = "button";
  fireBtn.className = "insp-logi-btn";
  fireBtn.dataset.action = "fire-worker";
  fireBtn.textContent = "− Entlassen";
  fireBtn.disabled = !info.canFire;
  fireBtn.addEventListener("click", () => onAction("fire"));
  actions.append(hireBtn, fireBtn);
  wrap.append(head, actions);

  if (info.jobs.length > 0 || info.freeWorkers > 0) {
    const list = document.createElement("div");
    list.className = "insp-logi-trucks";
    for (const job of info.jobs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "insp-logi-truck-row";
      btn.dataset.jobId = String(job.id);
      btn.innerHTML = `${upgradeIcon(job.upgrade, 18)}<div><b></b><span></span></div><em class="focus-pill"></em>`;
      btn.querySelector("b")!.textContent = `${job.workerName} · ${job.upgradeName}`;
      btn.querySelector("span")!.textContent = `Baustelle ${job.houseLabel}`;
      btn.querySelector("em")!.textContent = `${job.percent} % ⌖`;
      btn.addEventListener("click", () => onFocusHouse(job.houseCell));
      list.append(btn);
    }
    for (let i = 0; i < info.freeWorkers; i += 1) {
      const row = document.createElement("div");
      row.className = "insp-logi-truck-row idle";
      row.innerHTML = `<span class="idle-dot" aria-hidden="true"></span><div><b></b><span></span></div><em class="focus-pill">Frei</em>`;
      row.querySelector("b")!.textContent = `Bauarbeiter #${info.jobs.length + i + 1}`;
      row.querySelector("span")!.textContent = "Bereit am Bauhof · wartet auf Haus-Upgrade";
      list.append(row);
    }
    wrap.append(list);
  }
  return wrap;
}

function houseUpgradesPanel(
  info: InspectHouseUpgrades,
  onUpgrade: (upgrade: HouseUpgradeId) => void,
  onSelectConstructionTool: () => void,
  onFocusCompany: (cell: number) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-upgrades";
  wrap.dataset.capacity = info.capacityStatus;

  const title = document.createElement("div");
  title.className = "insp-upg-title";
  const capText =
    info.capacityStatus === "no_company"
      ? "Keine Baufirma"
      : `${info.freeWorkers}/${info.totalWorkers} Bauarbeiter frei`;
  title.innerHTML = `<span>Haus-Upgrades</span><span class="insp-upg-cap"></span>`;
  title.querySelector(".insp-upg-cap")!.textContent = capText;
  wrap.append(title);

  if (info.capacityStatus !== "ready") {
    const alert = document.createElement("div");
    alert.className = "insp-upg-alert";
    const strong = document.createElement("strong");
    const msg = document.createElement("span");
    const cta = document.createElement("button");
    cta.type = "button";
    cta.className = "insp-upg-alert-btn";
    if (info.capacityStatus === "no_company") {
      strong.textContent = "Baufirma nötig";
      msg.textContent = "Bau zuerst eine Baufirma (Baumenü → Logistik) und stell dort Bauarbeiter ein, um Haus-Upgrades zu bauen.";
      cta.textContent = "Baufirma auswählen";
      cta.dataset.action = "pick-construction-tool";
      cta.addEventListener("click", () => onSelectConstructionTool());
    } else if (info.capacityStatus === "no_workers") {
      strong.textContent = "Keine Bauarbeiter eingestellt";
      msg.textContent = "Deine Baufirma hat noch 0 Bauarbeiter. Stell dort mindestens einen Arbeiter ein.";
      cta.textContent = "Zur Baufirma";
      cta.dataset.action = "focus-construction";
      cta.addEventListener("click", () => {
        if (info.firstCompanyCell !== null) onFocusCompany(info.firstCompanyCell);
      });
    } else {
      strong.textContent = "Alle Bauarbeiter beschäftigt";
      msg.textContent = `Aktuell sind alle ${info.totalWorkers} Bauarbeiter auf Baustellen. Warte kurz oder stell mehr Arbeiter ein.`;
      cta.textContent = "Zur Baufirma";
      cta.dataset.action = "focus-construction";
      cta.addEventListener("click", () => {
        if (info.firstCompanyCell !== null) onFocusCompany(info.firstCompanyCell);
      });
    }
    alert.append(strong, msg, cta);
    wrap.append(alert);
  }

  const list = document.createElement("div");
  list.className = "insp-upg-list";
  for (const row of info.rows) {
    const el = document.createElement("div");
    el.className = `insp-upg-row ${row.status}`;
    el.dataset.upgrade = row.id;

    const ic = document.createElement("span");
    ic.innerHTML = upgradeIcon(row.id, 22);

    const body = document.createElement("div");
    body.className = "insp-upg-info";
    const b = document.createElement("b");
    b.textContent = row.name;
    const sp = document.createElement("span");
    sp.textContent = row.status === "building"
      ? `${row.phaseLabel ?? "Im Bau"} (${row.workerName ?? "Bauarbeiter"}) · ${row.shortBonus}`
      : `${row.shortBonus} · ${row.costText}`;
    body.append(b, sp);

    if (row.status === "building") {
      const bar = document.createElement("div");
      bar.className = "insp-upg-bar";
      bar.innerHTML = `<i style="width:${row.percent ?? 0}%"></i>`;
      body.append(bar);
    } else if (row.status === "available" && !row.canBuild && row.disabledReason) {
      const reasonEl = document.createElement("em");
      reasonEl.className = "insp-upg-reason";
      reasonEl.textContent = row.disabledReason;
      body.append(reasonEl);
    }

    el.append(ic, body);

    if (row.status === "done") {
      const badge = document.createElement("span");
      badge.className = "insp-upg-badge done";
      badge.textContent = "Fertig";
      el.append(badge);
    } else if (row.status === "building") {
      const badge = document.createElement("span");
      badge.className = "insp-upg-badge building";
      badge.textContent = `${row.percent ?? 0} %`;
      el.append(badge);
    } else {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = row.canBuild ? "insp-upg-btn" : "insp-upg-btn is-locked";
      btn.dataset.upgradeBtn = row.id;
      btn.textContent = "Bauen";
      if (!row.canBuild) {
        btn.setAttribute("aria-disabled", "true");
        if (row.disabledReason) btn.title = row.disabledReason;
      }
      wireActionButton(btn, `house-upgrade:${row.id}`, () => onUpgrade(row.id));
      el.append(btn);
    }
    list.append(el);
  }
  wrap.append(list);
  return wrap;
}

function logisticsDepotPanel(
  info: InspectLogistics,
  onAction: (action: "hire" | "fire") => void,
  onSelectTruck: (id: number) => void,
  onFocusDepot: (cell: number) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-logistics";

  const head = document.createElement("div");
  head.className = "insp-logi-head";
  const hint = document.createElement("span");
  hint.textContent = info.hint;
  head.append(hint);

  const actions = document.createElement("div");
  actions.className = "insp-logi-actions";
  const hireBtn = document.createElement("button");
  hireBtn.type = "button";
  hireBtn.className = "insp-logi-btn primary";
  hireBtn.dataset.action = "hire-driver";
  hireBtn.textContent = info.drivers >= info.maxDrivers ? "Alle 4 Fahrer besetzt" : `+ Fahrer einstellen (${info.hireCost} €)`;
  hireBtn.disabled = !info.canHire;
  hireBtn.addEventListener("click", () => onAction("hire"));

  const fireBtn = document.createElement("button");
  fireBtn.type = "button";
  fireBtn.className = "insp-logi-btn";
  fireBtn.dataset.action = "fire-driver";
  fireBtn.textContent = "− Entlassen";
  fireBtn.disabled = !info.canFire;
  fireBtn.addEventListener("click", () => onAction("fire"));
  actions.append(hireBtn, fireBtn);
  wrap.append(head, actions);

  const idleDrivers = Math.max(0, info.drivers - info.trucks.length);
  if (info.trucks.length > 0 || idleDrivers > 0) {
    const list = document.createElement("div");
    list.className = "insp-logi-trucks";
    for (const tr of info.trucks) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "insp-logi-truck-row";
      btn.dataset.truckId = String(tr.id);
      btn.title = `Kamera direkt zu ${tr.driverName} (${tr.plate}) springen`;
      btn.innerHTML = `${cargoIcon(tr.cargo, 18)}<div><b></b><span></span></div><em class="focus-pill"></em>`;
      btn.querySelector("b")!.textContent = `${tr.driverName} · ${tr.plate}`;
      btn.querySelector("span")!.textContent = `${tr.orderTitle} (${tr.route})`;
      btn.querySelector("em")!.textContent = `${tr.cargoText} ⌖`;
      btn.addEventListener("click", () => onSelectTruck(tr.id));
      list.append(btn);
    }
    for (let i = 0; i < idleDrivers; i += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "insp-logi-truck-row idle";
      btn.dataset.depotCell = String(info.depotCell);
      btn.title = "Fahrer wartet im Depot — Kamera auf Spedition";
      btn.innerHTML = `<span class="idle-dot" aria-hidden="true"></span><div><b></b><span></span></div><em class="focus-pill">Im Depot</em>`;
      btn.querySelector("b")!.textContent = `Fahrer #${info.trucks.length + i + 1}`;
      btn.querySelector("span")!.textContent = "Bereit im Depot · wartet auf Route";
      btn.addEventListener("click", () => onFocusDepot(info.depotCell));
      list.append(btn);
    }
    wrap.append(list);
  }
  return wrap;
}

function truckDetailPanel(
  card: InspectTruckCard,
  onFollow: (id: number) => void,
  onFocusDepot: (cell: number) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-truck-card";

  const cargoRow = document.createElement("div");
  cargoRow.className = "insp-truck-cargo";
  cargoRow.innerHTML = `${cargoIcon(card.cargo, 22)}<div><b></b><span></span></div>`;
  cargoRow.querySelector("b")!.textContent = card.loadedText;
  cargoRow.querySelector("span")!.textContent = `${card.orderTitle} · ${card.phaseLabel}`;

  const routeRow = document.createElement("div");
  routeRow.className = "insp-truck-route";
  routeRow.innerHTML = `<span></span><div class="insp-truck-bar"><i style="width:${Math.round(card.progress * 100)}%"></i></div>`;
  routeRow.querySelector("span")!.textContent = `${card.fromLabel} → ${card.toLabel} (${Math.round(card.progress * 100)} %)`;

  const effect = document.createElement("div");
  effect.className = "insp-truck-effect";
  effect.textContent = card.effectLabel;

  const actions = document.createElement("div");
  actions.className = "insp-truck-actions";
  const followBtn = document.createElement("button");
  followBtn.type = "button";
  followBtn.className = card.following ? "insp-logi-btn active" : "insp-logi-btn primary";
  followBtn.dataset.action = "follow-truck";
  followBtn.textContent = card.following ? "Folgen stoppen" : "LKW verfolgen";
  followBtn.addEventListener("click", () => onFollow(card.id));

  const depotBtn = document.createElement("button");
  depotBtn.type = "button";
  depotBtn.className = "insp-logi-btn";
  depotBtn.dataset.action = "focus-depot";
  depotBtn.textContent = "Zur Spedition";
  depotBtn.addEventListener("click", () => onFocusDepot(card.depotCell));

  actions.append(followBtn, depotBtn);
  wrap.append(cargoRow, routeRow, effect, actions);
  return wrap;
}

function tradeChip(text: string): HTMLElement {
  const chip = document.createElement("em");
  chip.textContent = text;
  return chip;
}

/** One tap for everybody instead of up to twenty: fills as many seats as there are people looking for work. */
function hireAllButton(count: number, onHireAll: () => void): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "insp-hire-all";
  button.textContent = `${count} freie Stellen auf einmal besetzen`;
  wireActionButton(button, "hire:all", onHireAll);
  return button;
}

function hireRow(hire: InspectHire, onHire: () => void): HTMLElement {
  const row = document.createElement("div");
  row.className = "insp-hire";
  const copy = document.createElement("div");
  const name = document.createElement("b");
  name.textContent = hire.name;
  const detail = document.createElement("span");
  detail.textContent = hire.detail;
  copy.append(name, detail);
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Anstellen";
  wireActionButton(button, `hire:${hire.home}:${hire.slot}`, onHire);
  row.append(copy, button);
  return row;
}

const TRACK_ROLES: { id: "janitor" | "artist" | "mascot" | "ranger"; label: string }[] = [
  { id: "janitor", label: "Hausmeister" },
  { id: "artist", label: "Künstler" },
  { id: "mascot", label: "Maskottchen" },
  { id: "ranger", label: "Ranger" },
];

function trackRow(track: InspectTrack, onTrack: (role: "janitor" | "artist" | "mascot" | "ranger") => void): HTMLElement {
  const row = document.createElement("div");
  row.className = "insp-track";
  const copy = document.createElement("div");
  const name = document.createElement("b");
  name.textContent = track.name;
  const detail = document.createElement("span");
  detail.textContent = track.detail;
  copy.append(name, detail);
  const actions = document.createElement("div");
  actions.className = "insp-track-roles";
  for (const role of TRACK_ROLES) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = role.label;
    button.className = track.role === role.id ? "on" : "";
    wireActionButton(button, `track:${track.home}:${track.slot}:${role.id}`, () => onTrack(role.id));
    actions.append(button);
  }
  row.append(copy, actions);
  return row;
}

function cityNewCard(onCreate: () => void): HTMLElement {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "city-new";
  card.setAttribute("aria-label", "Neue Stadt");
  card.innerHTML = "<b>+</b><span>Neue Stadt</span>";
  card.addEventListener("click", onCreate);
  return card;
}

function townCard(town: ShowTown, onOpen: () => void, onReset: () => void): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "town-wrap";
  const card = document.createElement("button");
  card.type = "button";
  card.className = "town-card";
  card.dataset.town = town.id;
  const image = document.createElement("img");
  image.src = `${BASE_URL}staedte/${town.id}.webp`;
  image.alt = "";
  image.loading = "lazy";
  image.width = 480;
  image.height = 270;
  const name = document.createElement("strong");
  name.textContent = town.name;
  const biome = document.createElement("em");
  biome.textContent = biomePreset(town.biome).label;
  const blurb = document.createElement("span");
  blurb.textContent = town.blurb;
  card.append(image, biome, name, blurb);
  card.addEventListener("click", onOpen);
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "town-reset";
  reset.dataset.reset = town.id;
  reset.hidden = true;
  reset.textContent = "Zurücksetzen";
  reset.setAttribute("aria-label", `${town.name} auf den Anfang zurücksetzen`);
  reset.addEventListener("click", onReset);
  wrap.append(card, reset);
  return wrap;
}

function liveCityCard(entry: RoomCard, onJoin: () => void): HTMLElement {
  const full = entry.players >= ROOM_MAX_PLAYERS;
  const label = entry.name || entry.code;
  const hosts = (entry.hosts ?? []).filter(Boolean);
  const card = document.createElement("article");
  card.className = full ? "city-card live-card full" : "city-card live-card";
  card.dataset.code = entry.code;
  card.tabIndex = full ? -1 : 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", full ? `${label} ist voll` : `${label} beitreten`);
  if (full) card.setAttribute("aria-disabled", "true");

  const top = document.createElement("div");
  top.className = "city-card-top";
  top.append(cityThumb(entry));
  const badge = document.createElement("em");
  badge.className = "live-tag";
  badge.textContent = full ? "Voll" : "Online";
  top.append(badge);

  const body = document.createElement("div");
  body.className = "city-card-body";
  const title = document.createElement("strong");
  title.textContent = label;

  const hostLine = document.createElement("span");
  hostLine.className = "live-host";
  hostLine.innerHTML = glyph("people");
  const hostNames = document.createElement("b");
  hostNames.textContent = hosts.length > 0 ? hosts.join(" · ") : "Spieler online";
  hostLine.append(hostNames);

  const chips = document.createElement("div");
  chips.className = "live-chips";
  chips.append(
    liveChip("people", `${Math.min(entry.players, ROOM_MAX_PLAYERS)}/${ROOM_MAX_PLAYERS}`),
    liveChip("home", entry.level ? `Level ${entry.level}` : money.format(entry.population)),
    liveChip("work", `${compactMoney(entry.funds)} €`),
  );

  const join = document.createElement("button");
  join.type = "button";
  join.className = "live-join";
  join.textContent = full ? "Voll" : "Beitreten";
  join.disabled = full;
  join.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!full) onJoin();
  });

  body.append(title, hostLine, chips, join);
  const open = () => {
    if (!full) onJoin();
  };
  card.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(".live-join")) return;
    open();
  });
  card.addEventListener("keydown", (event) => {
    if (full) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });
  card.append(top, body);
  return card;
}

function liveChip(icon: "people" | "home" | "work", text: string): HTMLElement {
  const chip = document.createElement("span");
  chip.className = "live-chip";
  chip.innerHTML = glyph(icon);
  const label = document.createElement("em");
  label.textContent = text;
  chip.append(label);
  return chip;
}

function cityCard(entry: RoomCard, options: { onOpen: () => void; onDelete: () => void; onRestore?: () => void }): HTMLElement {
  const label = entry.name || entry.code;
  const card = document.createElement("article");
  card.className = "city-card";
  card.dataset.code = entry.code;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `${label} öffnen`);
  const top = document.createElement("div");
  top.className = "city-card-top";
  top.append(cityThumb(entry));
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "city-delete";
  remove.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5"/></svg><span>Löschen</span>';
  remove.setAttribute("aria-label", `${label} löschen`);
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    options.onDelete();
  });
  const body = document.createElement("div");
  body.className = "city-card-body";
  const title = document.createElement("strong");
  title.textContent = label;
  const tiers = cityStatTiers(entry.population, entry.funds);
  const statsWrap = document.createElement("div");
  statsWrap.className = "city-stats";

  const popChip = document.createElement("span");
  popChip.className = "city-stat-chip city-stat-pop";
  popChip.dataset.tier = tiers.population;
  popChip.innerHTML = `${SVG_STAT_PEOPLE}<span>${money.format(entry.population)} Einw.</span>`;
  statsWrap.append(popChip);

  const fundsChip = document.createElement("span");
  fundsChip.className = "city-stat-chip city-stat-funds";
  fundsChip.dataset.tier = tiers.funds;
  fundsChip.innerHTML = `${SVG_STAT_COIN}<span>${compactMoney(entry.funds)} €</span>`;
  statsWrap.append(fundsChip);

  const played = formatSavedAt(entry.savedAt);
  if (played) {
    const timeChip = document.createElement("span");
    timeChip.className = "city-stat-chip city-stat-time";
    timeChip.innerHTML = `${SVG_STAT_CLOCK}<span>${played}</span>`;
    statsWrap.append(timeChip);
  }
  if (entry.name && entry.name.toLowerCase() !== entry.code.toLowerCase()) {
    const codeChip = document.createElement("span");
    codeChip.className = "city-stat-chip city-stat-code";
    codeChip.textContent = entry.code;
    statsWrap.append(codeChip);
  }
  body.append(title, statsWrap);
  // Own row for the buttons: a finger that just misses the bin must never load the city
  const foot = document.createElement("div");
  foot.className = "city-foot";
  const play = document.createElement("button");
  play.type = "button";
  play.className = "city-play";
  play.textContent = "Spielen";
  play.setAttribute("aria-label", `${label} spielen`);
  play.addEventListener("click", (event) => {
    event.stopPropagation();
    options.onOpen();
  });
  foot.append(play, remove);
  foot.addEventListener("click", (event) => event.stopPropagation());
  foot.addEventListener("keydown", (event) => event.stopPropagation());
  if (entry.backup && options.onRestore) {
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "city-restore";
    restore.textContent = `Backup wiederherstellen (${money.format(entry.backup.population)} Einwohner)`;
    restore.addEventListener("click", (event) => {
      event.stopPropagation();
      options.onRestore?.();
    });
    body.append(restore);
  }
  body.append(foot);
  const open = () => options.onOpen();
  card.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(".city-foot, .city-restore")) return;
    open();
  });
  card.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });
  card.append(top, body);
  return card;
}

function roomsEmpty(title: string, hint: string): HTMLElement {
  const empty = document.createElement("div");
  empty.className = "rooms-empty";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const copy = document.createElement("span");
  copy.textContent = hint;
  empty.append(heading, copy);
  return empty;
}

function lobbyPlayerRow(entry: LobbyPlayerCard, onJoin: (code: string) => void): HTMLElement {
  const row = document.createElement("div");
  row.className = entry.online ? "player-row online" : "player-row";
  const avatar = document.createElement("span");
  avatar.className = "player-avatar";
  avatar.setAttribute("aria-hidden", "true");
  if (entry.color) avatar.style.background = entry.color;
  avatar.textContent = profileInitial(entry.name);

  const copy = document.createElement("span");
  copy.className = "player-copy";
  const title = document.createElement("strong");
  title.textContent = entry.self ? `${entry.name} (du)` : entry.name;
  const meta = document.createElement("span");
  meta.className = "player-meta";
  if (entry.online) {
    meta.textContent = entry.city ? `in ${entry.city}` : "online";
  } else {
    meta.textContent = "offline";
  }
  copy.append(title, meta);

  const status = document.createElement("em");
  status.className = entry.online ? "player-status online" : "player-status";
  if (entry.online) {
    status.innerHTML = `<span class="player-dot" aria-hidden="true"></span>Online`;
  } else {
    status.textContent = "Offline";
  }

  row.append(avatar, copy, status);
  if (entry.online && entry.code && (entry.players ?? 1) < 2) {
    const join = document.createElement("button");
    join.type = "button";
    join.className = "player-join";
    join.textContent = "Beitreten";
    join.setAttribute("aria-label", `${entry.name} in ${entry.city ?? entry.code} beitreten`);
    join.addEventListener("click", () => onJoin(entry.code!));
    row.append(join);
  }
  return row;
}

type OverlayKey = "zones" | "power" | "water" | "mood" | "services" | "logistics" | "contour" | "wind" | "surf" | "traffic";
type OverlayState = Record<OverlayKey, boolean>;

function overlayCycleMode(overlays: OverlayState): "off" | OverlayKey {
  if (overlays.surf) return "surf";
  if (overlays.traffic) return "traffic";
  if (overlays.wind) return "wind";
  if (overlays.contour) return "contour";
  if (overlays.mood) return "mood";
  if (overlays.services) return "services";
  if (overlays.logistics) return "logistics";
  if (overlays.power) return "power";
  if (overlays.water) return "water";
  if (overlays.zones) return "zones";
  return "off";
}

const OVERLAY_LEGEND_META: Record<"traffic" | "wind" | "mood" | "services" | "logistics" | "power" | "water" | "contour", { title: string; items: { color: string; label: string }[] }> = {
  traffic: {
    title: "Verkehr",
    items: [
      { color: "#2fd466", label: "Freie Fahrt" },
      { color: "#ffc12e", label: "Zäh" },
      { color: "#f03a1c", label: "Stau" },
    ],
  },
  contour: {
    title: "Höhenlinien (G)",
    items: [
      { color: "#1c2921", label: "Höhenlinie (2 m)" },
      { color: "#0f1712", label: "Hauptlinie (10 m)" },
      { color: "#3dadeb", label: "Schneegrenze" },
    ],
  },
  wind: {
    title: "Wind",
    items: [
      { color: "#5c6b94", label: "Windstill" },
      { color: "#33a89e", label: "Leicht" },
      { color: "#f7ba3d", label: "Gut fürs Windrad" },
      { color: "#db4a2e", label: "Sehr stark" },
    ],
  },
  mood: {
    title: "Stimmung",
    items: [
      { color: "#45bc68", label: "Glücklich" },
      { color: "#ebb944", label: "Neutral" },
      { color: "#dc4f3d", label: "Unzufrieden" },
      { color: "#389c78", label: "Park / Wahrzeichen" },
    ],
  },
  services: {
    title: "Dienst-Abdeckung",
    items: [
      { color: "#f2c249", label: "Dienstgebäude" },
      { color: "#2ea866", label: "3+ Dienste" },
      { color: "#4db5c8", label: "1–2 Dienste" },
      { color: "#c95a4c", label: "Ohne Abdeckung" },
    ],
  },
  logistics: {
    title: "Logistik & Lieferketten",
    items: [
      { color: "#f2be46", label: "Spedition" },
      { color: "#38c46e", label: "Beliefert (+18 %)" },
      { color: "#48a8db", label: "Erzeuger / Hub" },
      { color: "#62737c", label: "Unbeliefert" },
    ],
  },
  power: {
    title: "Stromnetz",
    items: [
      { color: "#ffd45a", label: "Versorgt" },
      { color: "#8a3d36", label: "Kein Strom" },
    ],
  },
  water: {
    title: "Wassernetz",
    items: [
      { color: "#4ea6e6", label: "Versorgt" },
      { color: "#4a5a66", label: "Kein Wasser" },
    ],
  },
};

function renderOverlayLegend(overlays: OverlayState, onOverlay: (key: OverlayKey, enabled: boolean) => void): void {
  const host = document.querySelector<HTMLElement>("#overlay-legend");
  if (!host) return;
  if (overlays.surf) {
    renderSurfReport(host, () => onOverlay("surf", false));
    return;
  }
  closeSurfReport(host);
  const activeKey: "traffic" | "wind" | "mood" | "services" | "logistics" | "power" | "water" | null =
    overlays.traffic ? "traffic"
    : overlays.wind ? "wind"
    : overlays.mood ? "mood"
    : overlays.services ? "services"
    : overlays.logistics ? "logistics"
    : overlays.power ? "power"
    : overlays.water ? "water"
    : null;
  if (!activeKey) {
    host.hidden = true;
    host.textContent = "";
    return;
  }
  const meta = OVERLAY_LEGEND_META[activeKey];
  host.hidden = false;
  host.textContent = "";
  const head = document.createElement("div");
  head.className = "ov-leg-head";
  const title = document.createElement("strong");
  title.textContent = meta.title;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "ov-leg-close";
  close.setAttribute("aria-label", `${meta.title} ausblenden`);
  close.textContent = "×";
  close.addEventListener("click", () => onOverlay(activeKey, false));
  head.append(title, close);
  const list = document.createElement("div");
  list.className = "ov-leg-items";
  for (const item of meta.items) {
    const chip = document.createElement("span");
    chip.className = "ov-leg-item";
    const dot = document.createElement("i");
    dot.style.background = item.color;
    chip.append(dot, document.createTextNode(item.label));
    list.append(chip);
  }
  host.append(head, list);
}

function formatSavedAt(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const diff = Date.now() - date.getTime();
  if (diff < 45_000) return "jetzt";
  if (diff < 3_600_000) return `vor ${Math.max(1, Math.floor(diff / 60_000))} Min.`;
  if (diff < 22 * 3_600_000) return `vor ${Math.max(1, Math.floor(diff / 3_600_000))} Std.`;
  if (diff < 48 * 3_600_000) return "gestern";
  if (diff < 6 * 86_400_000) return `vor ${Math.max(2, Math.floor(diff / 86_400_000))} Tagen`;
  return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" }).format(date);
}

function renderNote(entry: PatchNote, latest: boolean, noteIso: (at: string) => string | null): HTMLElement {
  const card = document.createElement("article");
  card.className = latest ? "note-card latest" : "note-card";
  const title = document.createElement("h3");
  title.textContent = `${entry.version} · ${entry.title}`;
  const time = document.createElement("time");
  const iso = noteIso(entry.at);
  if (iso) time.dateTime = iso;
  time.textContent = entry.at;
  const list = document.createElement("ul");
  for (const item of entry.items) {
    const row = document.createElement("li");
    row.textContent = item;
    list.append(row);
  }
  card.append(title, time, list);
  return card;
}

function tag(text: string, tone: string): HTMLElement {
  const node = document.createElement("em");
  if (tone) node.className = tone;
  node.textContent = text;
  return node;
}

function mark(kind: InspectKind): string {
  if (kind === "home") return glyph("home");
  if (kind === "car") return glyph("car");
  if (kind === "power") return glyph("bolt");
  if (kind === "water") return glyph("drop");
  if (kind === "work") return glyph("work");
  if (kind === "farm") return glyph("food");
  if (kind === "mine") return glyph("work");
  if (kind === "lumber") return glyph("work");
  if (kind === "airport") return glyph("plane");
  if (kind === "harbor") return glyph("boat");
  if (kind === "logistics" || kind === "truck") return glyph("truck");
  if (kind === "construction") return upgradeIcon("construction", 20);
  return glyph("book");
}

function glyph(icon: InspectStat["icon"] | "people"): string {
  const paths: Record<string, string> = {
    people: `<circle cx="12" cy="8" r="3"/><path d="M5 19c1.2-3 3.4-4.5 7-4.5S17.8 16 19 19"/>`,
    family: `<circle cx="8" cy="8" r="2.4"/><circle cx="16" cy="8" r="2.4"/><path d="M3 19c.8-2.6 2.4-4 5-4s4.2 1.4 5 4M11 19c.8-2.6 2.4-4 5-4s4.2 1.4 5 4"/>`,
    car: `<path d="M4 15h16l-1.4-4.2A2 2 0 0 0 16.7 9H7.3a2 2 0 0 0-1.9 1.8L4 15Z"/><circle cx="7.5" cy="16.5" r="1.4"/><circle cx="16.5" cy="16.5" r="1.4"/>`,
    bolt: `<path d="M13 2 5 14h6l-1 8 9-13h-6l0-7Z"/>`,
    drop: `<path d="M12 3s6 6.2 6 10a6 6 0 0 1-12 0c0-3.8 6-10 6-10Z"/>`,
    book: `<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16H7.5A2.5 2.5 0 0 0 5 21.5Z"/><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3"/>`,
    home: `<path d="M4 11.5 12 4l8 7.5"/><path d="M7 10.5V20h10v-9.5"/>`,
    work: `<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 7V5h8v2"/>`,
    food: `<path d="M12 3c2.4 3.2 4 6 4 8.4A4 4 0 0 1 8 11.4C8 9 9.6 6.2 12 3Z"/><path d="M12 21V12"/>`,
    plane: `<path d="M3 13.5 12 11l9 2.5-9 2.5Z"/><path d="M12 4v16"/><path d="M8 18h8"/>`,
    boat: `<path d="M4 14h16l-2 4H6Z"/><path d="M7 14V9h4v5"/><path d="M12 14V7h5v7"/>`,
    truck: `<rect x="2.5" y="7" width="11.5" height="9" rx="1.4"/><path d="M14 9.5h4.2l2.3 3.2V16H14Z"/><circle cx="7" cy="17.2" r="2"/><circle cx="17.2" cy="17.2" r="2"/>`,
    box: `<path d="M4.5 9 12 5l7.5 4v8.5L12 21l-7.5-3.5Z"/><path d="M4.5 9 12 12.5 19.5 9M12 12.5V21"/>`,
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[icon] ?? paths.book}</svg>`;
}

function paintDemand(key: string, value: number): void {
  const label = required(`#dem-${key}`);
  const bar = required<HTMLElement>(`#bar-${key}`);
  label.textContent = `${value > 0 ? "+" : ""}${value}`;
  bar.style.width = `${Math.min(100, Math.abs(value))}%`;
  bar.style.background = value >= 0 ? "#5f9a48" : "#d9482c";
}

function required<T extends Element = HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Element fehlt: ${selector}`);
  return node;
}

function requiredButton(selector: string): HTMLButtonElement {
  return required(selector);
}

function requiredInput(selector: string): HTMLInputElement {
  return required(selector);
}

let lastSelectedPlane: PlaneKind = "sport";

function airportFlightPanel(hasPark: boolean, onStart: (kind: PlaneKind) => void): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-plane";
  const kinds: PlaneKind[] = ["sport", "biplane", "jet"];
  let chosen: PlaneKind = lastSelectedPlane;

  const head = document.createElement("div");
  head.className = "insp-plane-head";
  head.innerHTML = `<p class="insp-plane-kicker">Flugzeug selber fliegen</p><span class="insp-plane-mode">Cockpit oder von hinten</span>`;
  wrap.append(head);

  const grid = document.createElement("div");
  grid.className = "insp-plane-grid";
  const cards: HTMLButtonElement[] = [];
  for (const k of kinds) {
    const spec = PLANE_SPECS[k];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `insp-plane-card${k === chosen ? " active" : ""}`;
    btn.innerHTML = `<span class="insp-plane-swatch" style="background:${spec.swatch}"></span><span class="insp-plane-name">${spec.name}</span><span class="insp-plane-badge">${spec.badge}</span>`;
    btn.addEventListener("click", () => {
      chosen = k;
      lastSelectedPlane = k;
      for (const c of cards) c.classList.toggle("active", c === btn);
      desc.textContent = spec.tagline;
    });
    cards.push(btn);
    grid.append(btn);
  }
  wrap.append(grid);

  const desc = document.createElement("p");
  desc.className = "insp-plane-desc";
  desc.textContent = PLANE_SPECS[chosen].tagline;
  wrap.append(desc);

  if (hasPark) {
    const parkHint = document.createElement("p");
    parkHint.className = "insp-plane-park";
    parkHint.textContent = "Ozean-Pfeil im Flug zeigt den Direktflug zum Erlebnispark (inkl. Fallschirmsprung!).";
    wrap.append(parkHint);
  }

  const launch = document.createElement("button");
  launch.type = "button";
  launch.className = "insp-plane-launch";
  launch.textContent = "Abheben";
  launch.addEventListener("click", () => onStart(chosen));
  wrap.append(launch);
  return wrap;
}

function mineEnterPanel(summary: string, workers: number, onEnter: () => void): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-mine";

  const head = document.createElement("div");
  head.className = "insp-mine-head";
  const kicker = document.createElement("p");
  kicker.className = "insp-mine-kicker";
  kicker.textContent = "Unter Tage";
  const badge = document.createElement("span");
  badge.className = "insp-mine-mode";
  badge.textContent = workers > 0 ? `${workers} Bergleute` : "Noch niemand eingestellt";
  head.append(kicker, badge);
  wrap.append(head);

  const desc = document.createElement("p");
  desc.className = "insp-mine-desc";
  desc.textContent = summary
    ? `Im Abbau: ${summary}. Drinnen wählst du, was abgebaut wird, suchst neue Adern und hilfst selbst mit.`
    : "Noch keine Ader gefunden, deshalb bringt das Bergwerk nur die Hälfte. Geh hinein und spreng einen Stollen frei, der erste ist gratis.";
  wrap.append(desc);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "insp-mine-launch";
  btn.textContent = summary ? "In die Mine" : "Ader suchen";
  btn.addEventListener("click", onEnter);
  wrap.append(btn);
  return wrap;
}

function retailPricePanel(
  info: InspectRetailPrice,
  onPick: (tier: PriceTier) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-retail-panel";
  const title = document.createElement("div");
  title.className = "insp-retail-title";
  title.textContent = info.kind === "supermarket" ? "Lebensmittelpreis (Grundnahrungsmittel)" : "Spritpreis (Kraftstoff)";
  wrap.append(title);

  const row = document.createElement("div");
  row.className = "insp-price-btns";
  for (const tier of PRICE_TIER_ORDER) {
    const spec = PRICE_TIERS[tier];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `insp-price-btn ${tier}${info.tier === tier ? " active" : ""}`;
    btn.dataset.priceTier = tier;
    btn.setAttribute("aria-pressed", String(info.tier === tier));
    const lbl = document.createElement("strong");
    lbl.textContent = spec.label;
    const price = document.createElement("span");
    price.textContent = info.kind === "supermarket" ? spec.foodPriceText : spec.fuelPriceText;
    btn.append(lbl, price);
    btn.addEventListener("click", () => onPick(tier));
    row.append(btn);
  }
  wrap.append(row);

  const hint = document.createElement("p");
  hint.className = "insp-retail-hint";
  const activeSpec = PRICE_TIERS[info.tier];
  hint.textContent = info.kind === "supermarket" ? activeSpec.foodHint : activeSpec.fuelHint;
  wrap.append(hint);
  return wrap;
}

function cityPoliticsPanel(
  info: InspectCityPolitics,
  onFocusCell: (cell: number) => void,
  onOpenDirectory: () => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-politics-panel";
  const title = document.createElement("div");
  title.className = "insp-retail-title";
  title.textContent = "Stadt-Stimmung & Rathaus-Forderungen";
  wrap.append(title);

  const bar = document.createElement("div");
  bar.className = "fd-bar-track";
  if (info.totalResidents > 0) {
    for (const l of POLITICAL_LEANING_ORDER) {
      const pct = info.percents[l];
      if (pct <= 0) continue;
      const seg = document.createElement("span");
      seg.className = "fd-bar-seg";
      seg.style.width = `${pct}%`;
      seg.style.background = LEANING_INFO[l].color;
      seg.title = `${LEANING_INFO[l].label}: ${pct}%`;
      bar.append(seg);
    }
  } else {
    const empty = document.createElement("span");
    empty.className = "fd-bar-empty";
    empty.textContent = "Noch keine Einwohner";
    bar.append(empty);
  }
  wrap.append(bar);

  const leg = document.createElement("div");
  leg.className = "fd-legend";
  for (const l of POLITICAL_LEANING_ORDER) {
    const item = document.createElement("span");
    item.className = "fd-leg-item";
    const dot = document.createElement("i");
    dot.className = "fd-dot";
    dot.style.background = LEANING_INFO[l].color;
    const b = document.createElement("b");
    b.textContent = LEANING_INFO[l].label;
    const txt = document.createElement("span");
    txt.textContent = `${info.percents[l]}%`;
    item.append(dot, b, txt);
    leg.append(item);
  }
  wrap.append(leg);

  if (info.demands.length > 0) {
    const boxEl = document.createElement("div");
    boxEl.className = "fd-demands";
    const head = document.createElement("div");
    head.className = "fd-demands-head";
    head.textContent = `Aktive Forderungen (${info.demands.length})`;
    boxEl.append(head);
    for (const d of info.demands) {
      const row = document.createElement("div");
      row.className = `fd-demand-row ${d.severity}`;
      const copy = document.createElement("div");
      copy.className = "fd-demand-copy";
      const strong = document.createElement("strong");
      strong.textContent = d.title;
      const span = document.createElement("span");
      span.textContent = d.detail;
      copy.append(strong, span);
      row.append(copy);
      if (d.targetCell !== null) {
        const jump = document.createElement("button");
        jump.type = "button";
        jump.className = "fd-jump-btn";
        jump.textContent = "Zeigen";
        const cell = d.targetCell;
        jump.addEventListener("click", () => onFocusCell(cell));
        row.append(jump);
      }
      boxEl.append(row);
    }
    wrap.append(boxEl);
  } else {
    const calm = document.createElement("p");
    calm.className = "insp-retail-hint";
    calm.textContent = "Aktuell liegen keine dringenden Protest-Forderungen am Rathaus vor.";
    wrap.append(calm);
  }

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "insp-politics-open";
  openBtn.textContent = "Bewohner- & Familien-Verzeichnis öffnen";
  openBtn.addEventListener("click", onOpenDirectory);
  wrap.append(openBtn);
  return wrap;
}

/** All snow cannons together; `mode` only when they all have the same one. */
export interface SnowSystemView { total: number; running: number; mode: SnowCannonMode | null }

/** Skis as worn, so snowblades from the rental keep their name. */
const kitText = (ski: boolean): string => (ski ? (myKit().kind === "board" ? "Ski fahren" : rideText()) : "Snowboard fahren");

function skiResortPanel(
  snowDepthCm: number,
  onStartDropIn: () => void,
  onStartLift: () => void,
  queue?: { model: number; name: string; waiting: number; wait: string; restaurant?: boolean },
  onEnterRestaurant?: () => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski";

  const head = document.createElement("div");
  head.className = "insp-harbor-head";
  const title = document.createElement("strong");
  title.textContent = queue ? queue.name : "Skigebiet & Abfahrt";
  const badge = document.createElement("span");
  badge.className = "insp-ski-snow";
  badge.textContent = String(Math.round(snowDepthCm)) + " cm Schnee";
  head.append(title, badge);

  const actions = document.createElement("div");
  actions.className = "insp-harbor-actions";

  const rides = [false, true].map((ski) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-harbor-launch insp-ski-ride";
    btn.dataset.ski = ski ? "1" : "";
    btn.textContent = kitText(ski);
    btn.addEventListener("click", () => {
      pickSort(ski);
      onStartDropIn();
    });
    return btn;
  });

  const liftBtn = document.createElement("button");
  liftBtn.type = "button";
  liftBtn.className = "insp-harbor-launch";
  liftBtn.textContent = queue?.model === 3 ? "Erst mit dem Schlepplift hoch" : queue?.model === 4 ? "Erst mit der Pendelbahn hoch" : queue?.model === 2 ? "Erst mit der Gondel hoch" : "Erst mit dem Sessellift hoch";
  liftBtn.addEventListener("click", () => onStartLift());

  actions.append(...rides, liftBtn);
  wrap.append(head, actions);
  if (queue) {
    const line = document.createElement("p");
    line.className = "insp-lift-queue";
    line.dataset.liftQueue = "";
    const people = queue.waiting === 0 ? "Niemand wartet" : queue.waiting === 1 ? "1 Person wartet" : `${queue.waiting} Personen warten`;
    line.textContent = `Warteschlange an der Talstation: ${people} · Wartezeit ${queue.wait}`;
    wrap.append(line);
    if (queue.restaurant) {
      const note = document.createElement("small");
      note.className = "insp-treat-note";
      note.textContent = "Oben an der Bergstation: Gipfelrestaurant mit Aussicht. Geh zu Fuß hinein.";
      wrap.append(note);
      const enter = document.createElement("button");
      enter.type = "button";
      enter.className = "insp-harbor-launch";
      enter.dataset.liftRestaurant = "";
      enter.style.width = "100%";
      enter.style.marginTop = "8px";
      enter.textContent = "Zu Fuß ins Gipfelrestaurant";
      enter.addEventListener("click", () => onEnterRestaurant?.());
      wrap.append(enter);
    }
  }
  return wrap;
}

const TREAT_PICTURES: Record<SkiTreat, string> = {
  kakao: '<path d="M7 14h17v10a6 6 0 0 1-6 6h-5a6 6 0 0 1-6-6Z" fill="#c8452f"/><path d="M24 17h2a4 4 0 0 1 0 8h-2" fill="none" stroke="#c8452f" stroke-width="2.6"/><ellipse cx="15.500" cy="14" rx="8.500" ry="2.600" fill="#5b3524"/><path d="M12 8c-2-2 2-3 0-5M18 8c-2-2 2-3 0-5" fill="none" stroke="#8a7f86" stroke-width="1.800" stroke-linecap="round"/>',
  schmarrn: '<ellipse cx="17" cy="24" rx="14" ry="5" fill="#8a7f86"/><ellipse cx="17" cy="22.500" rx="14" ry="5" fill="#fff"/><path d="M8 21l4-5 5 3-3 5ZM16 17l6-3 4 6-6 4ZM12 14l5-3 3 4-5 3Z" fill="#e9b246" stroke="#b57a22"/><circle cx="25" cy="22" r="2" fill="#a52a3c"/><circle cx="10" cy="23.500" r="1.800" fill="#a52a3c"/>',
  skiwasser: '<path d="M10 7h14l-2 23H12Z" fill="#fff" stroke="#8a7f86"/><path d="M11 13h12l-1.400 16h-9.200Z" fill="#e2566a"/><path d="M19 12l5-9" stroke="#3b7fb0" stroke-width="2.200" stroke-linecap="round"/><circle cx="14" cy="20" r="1.100" fill="#f7b7c0"/><circle cx="19" cy="24" r="1.100" fill="#f7b7c0"/>',
};

/** Rental: boards, skis and snowblades, all free for now. */
function rentalPanel(): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski";
  const title = document.createElement("strong");
  title.textContent = "Verleih";
  const list = document.createElement("div");
  list.className = "insp-treats";
  SNOW_KITS.forEach((kit, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-treat insp-kit";
    btn.setAttribute("aria-pressed", String(index === kitIndex()));
    btn.innerHTML = `<img src="${BASE_URL}karten/kit_${kit.id}.webp" alt="" width="46" height="46"><span>${kit.name}</span><small>${kit.does}</small>`;
    btn.addEventListener("click", () => {
      for (const other of list.querySelectorAll(".insp-treat")) other.setAttribute("aria-pressed", String(other === btn));
      pickKit(index);
      for (const ride of document.querySelectorAll<HTMLElement>(".insp-ski-ride")) ride.textContent = kitText(ride.dataset.ski !== "");
    });
    list.append(btn);
  });
  const note = document.createElement("small");
  note.className = "insp-treat-note";
  note.textContent = "Kostenlos. Du kannst auch unterwegs wechseln: Stern antippen.";
  list.append(note);
  wrap.append(title, list);
  return wrap;
}

/** Counter of the mountain hut: one treat for the next run. */
function skiBarPanel(current: SkiTreat | null, onPick: (id: SkiTreat) => void): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski";
  const title = document.createElement("strong");
  title.textContent = "Skibar";
  const list = document.createElement("div");
  list.className = "insp-treats";
  for (const treat of SKI_TREATS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-treat";
    btn.setAttribute("aria-pressed", String(current === treat.id));
    btn.innerHTML = `<svg viewBox="0 0 34 34" aria-hidden="true">${TREAT_PICTURES[treat.id]}</svg><span>${treat.name}</span><small>${treat.does}</small>`;
    btn.addEventListener("click", () => {
      for (const other of list.querySelectorAll(".insp-treat")) other.setAttribute("aria-pressed", String(other === btn));
      onPick(treat.id);
    });
    list.append(btn);
  }
  const note = document.createElement("small");
  note.className = "insp-treat-note";
  note.textContent = "Wirkt bei deiner nächsten Fahrt.";
  list.append(note);
  wrap.append(title, list);
  return wrap;
}

/** One row of the snow system: a name and the three modes. */
function snowModeRow(label: string, current: SnowCannonMode | null, onChange: (mode: SnowCannonMode) => void): HTMLElement {
  const row = document.createElement("div");
  row.className = "insp-snow-row";
  const name = document.createElement("span");
  name.textContent = label;
  const modes = document.createElement("div");
  modes.className = "insp-ski-modes";
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", label);
  for (const [id, text] of [["auto", "Auto"], ["on", "Ein"], ["off", "Aus"]] as const) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-ski-mode-btn" + (current === id ? " active" : "");
    btn.setAttribute("aria-pressed", String(current === id));
    btn.textContent = text;
    btn.addEventListener("click", () => onChange(id));
    modes.append(btn);
  }
  row.append(name, modes);
  return row;
}

/** Snow system: this cannon and all of them at once. */
function snowSystemPanel(
  snow: SnowSystemView,
  own: { mode: SnowCannonMode; active: boolean; snowDepthCm: number } | null,
  onOwn: (mode: SnowCannonMode) => void,
  onAll: (mode: SnowCannonMode) => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski";
  const head = document.createElement("div");
  head.className = "insp-harbor-head";
  const title = document.createElement("strong");
  title.textContent = "Schneeanlage";
  const status = document.createElement("span");
  status.className = "insp-ski-snow";
  status.textContent = `${snow.running} von ${snow.total} ${snow.total === 1 ? "läuft" : "laufen"}`;
  head.append(title, status);
  wrap.append(head);
  if (own) wrap.append(snowModeRow("Diese Kanone", own.mode, onOwn));
  if (!own || snow.total > 1) wrap.append(snowModeRow(`Alle ${snow.total} Kanonen`, snow.mode, onAll));
  const note = document.createElement("small");
  note.className = "insp-snow-note";
  note.textContent = "Auto: Die Kanone läuft, sobald auf der Piste Schnee fehlt.";
  wrap.append(note);
  return wrap;
}

function harborSeaPanel(
  boats: number,
  firstBoatId: number,
  onSelectBoat: (id: number) => void,
  onStartWakeboarding: (role: "driver" | "rider") => void,
  onStartSurfing: () => void,
): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor";

  const head = document.createElement("div");
  head.className = "insp-harbor-head";
  const kicker = document.createElement("p");
  kicker.className = "insp-harbor-kicker";
  kicker.textContent = "Forschungsboot & Tauchen";
  const badge = document.createElement("span");
  badge.className = "insp-harbor-mode";
  badge.textContent = boats > 0 ? `${boats} Boot${boats > 1 ? "e" : ""} aktiv` : "Ozean-Expedition";
  head.append(kicker, badge);
  wrap.append(head);

  const desc = document.createElement("p");
  desc.className = "insp-harbor-desc";
  desc.textContent = boats > 0
    ? "Wähle dein Forschungsboot im Wasser, fahr aufs Meer hinaus und tauch nach Fischen, Schätzen & Seeungeheuern."
    : "Bau unten im Handel ein Forschungsboot, schick es aufs offene Meer und tauch selbst mit der Harpune ab.";
  wrap.append(desc);

  const actions = document.createElement("div");
  actions.className = "insp-harbor-actions";

  const wakeBtn = document.createElement("button");
  wakeBtn.type = "button";
  wakeBtn.className = "insp-harbor-launch insp-harbor-wake";
  wakeBtn.textContent = "Wakeboard fahren";
  wakeBtn.addEventListener("click", () => onStartWakeboarding("rider"));
  actions.append(wakeBtn);

  const driveBtn = document.createElement("button");
  driveBtn.type = "button";
  driveBtn.className = "insp-harbor-launch insp-harbor-wake";
  driveBtn.textContent = "Wakeboard-Boot steuern";
  driveBtn.title = "Allein ziehst du einen Computer-Boarder, im Koop deinen Mitspieler";
  driveBtn.addEventListener("click", () => onStartWakeboarding("driver"));
  actions.append(driveBtn);

  const surfBtn = document.createElement("button");
  surfBtn.type = "button";
  surfBtn.className = "insp-harbor-launch insp-harbor-surf";
  surfBtn.textContent = "Surfbrett nehmen";
  surfBtn.addEventListener("click", () => onStartSurfing());
  actions.append(surfBtn);

  if (boats > 0 && firstBoatId >= 0) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-harbor-launch";
    btn.textContent = "Zum Forschungsboot";
    btn.addEventListener("click", () => onSelectBoat(firstBoatId));
    actions.append(btn);
  }
  wrap.append(actions);
  return wrap;
}

function tierEmblemSvg(tier: LevelBadgeTier): string {
  if (tier === "platinum") {
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2l3 6.2 6.8.9-4.9 4.7 1.2 6.8L12 17.3 5.9 20.6l1.2-6.8L2.2 9.1 9 8.2z"/></svg>';
  }
  if (tier === "gold") {
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/></svg>';
  }
  if (tier === "silver") {
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 3l2.6 5.4 6 .8-4.3 4.2 1 5.9L12 16.5l-5.3 2.8 1-5.9-4.3-4.2 6-.8z"/></svg>';
  }
  if (tier === "bronze") {
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="10" r="5.5"/><path d="M9 15l-1.5 6 4.5-2.2L16.5 21 15 15"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 9h16v6H4z"/><path d="M9 9v6"/></svg>';
}
