import { seasonOf } from "../../../shared/src/season.ts";
import { BASE_URL } from "../base.ts";
import { CanvasSize } from "../render/canvasSize.ts";
import type * as THREE from "three";
import { BUILD_ASK_OFF, buildAsks, mountBuildConfirmBar, type BuildConfirmBar } from "./buildConfirmBar.ts";
/**
 * Tierpark UI: the gate panel in the city ("Tierpark betreten") and the park level overlay with its
 * own canvas, top bar with stats, build bar (Gehege, Wege, Stände, Deko, Abriss), ghost previews,
 * floating +€ at stands (no thought bubbles over visitors since 0.135). Clicking a habitat flies the camera
 * there and opens its panel; clicking an animal opens its card. The habitat build mode (furniture
 * on the habitat grid, preview, removal, dimmed surroundings) runs here too. Every change is a
 * zoo command.
 */
import {
  ServiceKind,
  ACT_INFO,
  JANITOR,
  MECH,
  type GuestContext,
  type Walker,
  hireAction,
  reserveByRole,
  litterShare,
  litterTotal,
  isBigTierpark,
  DAY_TICKS,
  HABITAT_COST,
  HABITAT_INFO,
  HABITAT_TILES,
  HABITAT_TYPES,
  ITEM_INFO,
  MAX_ITEMS,
  PARK_INFO,
  PARK_SIZE,
  PARK_TILE,
  STANDS,
  BLUEPRINTS,
  DIR_NAMES,
  autoRot,
  objectRot,
  tileAt,
  canBuildAt,
  trackClearance,
  isRotatableCode,
  ROTATABLE,
  FLAT_INFO,
  PITBIKE_BLUEPRINTS,
  PITBIKE_START_COST,
  pitbikeAtTile,
  pitbikeBlueprintById,
  pitbikeBlueprintCost,
  pitbikeBlueprintProblem,
  pitbikeLayout,
  pitbikeStartProblem,
  ratePitbike,
  type PitbikeBlueprint,
  STATION_COST,
  STATION_STEEL,
  TILE,
  ZOO_EVERY,
  FB_CATEGORIES,
  PARK_WALK_SPEED,
  WALK_EYE,
  parkBlocked,
  parkStart,
  parkWalkAt,
  stationTiles,
  walkable,
  PARK_HALF_WORLD,
  FB_CATEGORY_NAME,
  animalsIn,
  blockGrid,
  blueprintById,
  blueprintCost,
  blueprintProblem,
  blueprintStats,
  blueprintSteel,
  coasterAtTile,
  coasterLayout,
  dragLine,
  flatAtTile,
  flatHasPath,
  flatProblem,
  PARK_OBJECTS,
  inPark,
  flatRideRefs,
  flatTiles,
  parkRides,
  policeCapacity,
  type PoliceIncidentStatus,
  stationProblem,
  trackPath,
  habitatAt,
  habitatAtTile,
  habitatFits,
  habitatTiles,
  isEdge,
  itemAt,
  itemFits,
  itemSize,
  occupancy,
  parkFeedback,
  guestThoughtLines,
  feedbackDetail,
  fbGoLabel,
  parkRating,
  MILESTONES,
  MILESTONE_MASK,
  parkIndex,
  parkXY,
  speciesInfo,
  summarize,
  parkReport,
  type CityState,
  type Blueprint,
  type CrowdEvent,
  type FbCategory,
  type ActKind,
  type FbTarget,
  type FbPick,
  type HabitatType,
  type ParkBuild,
  type ParkObject,
  listStaff,
  type StaffRole,
  activeWildlife,
  wildAnimalStatus,
  type ZooOp,
  type ZooState,
  type FlatKind,
  type PieceKind,
} from "../../../shared/src/index.ts";
import { viewClimate } from "../game/devPrefs.ts";
import type { Cue } from "../audio/sfx.ts";
import { ParkScene, habitatWorld, tileWorld } from "../render/parkScene.ts";
import { TwoFingerTracker, type TouchPoint } from "../input/twoFingerCam.ts";
import { gfxProfile, loadGfxPreset } from "../render/quality.ts";
import { HandsUp } from "./handsUp.ts";
import { eventKinds } from "./handsUpGame.ts";
import { drawn, fbCategoryIcon, fbIcon, speciesIcon, toolIcon, parkDockIcon } from "./icons.ts";
import { compactMoney } from "./hud.ts";
import { type BuildState, type ZooPark } from "./zooView.ts";
import { PIECE_WHY, RidePanel } from "./ridePanel.ts";
import { PitbikePanel } from "./pitbikePanel.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "./avatarConfig.ts";
import { RidePhoto } from "./ridePhoto.ts";
import { glide } from "../walk/glide.ts";
import { PitbikeRide } from "../walk/pitbikeRide.ts";
import { GuestPanel } from "./guestPanel.ts";
import { blueprintThumb } from "./blueprintThumb.ts";
import { WalkMode } from "./walkMode.ts";
import { WalkStartBanner } from "./walkStart.ts";
import { MAP_LONG_PRESS_MS, MAP_LONG_PRESS_SLOP, MapContextMenu } from "./mapContextMenu.ts";
import { StaffPanel } from "./staffPanel.ts";
import { isCompactHud } from "./layout.ts";
import { setStableHtml } from "./stableHtml.ts";
import { updateRideAudio } from "../audio/sfx.ts";
import { isDevUiEnabled, openDevMenu } from "./devMenu.ts";
import { BrawlOverlay, type BrawlChoiceInfo } from "./brawlOverlay.ts";
import {
  applyBrawlAction,
  createBrawlMatch,
  forfeitBrawlFighter,
  stepBrawlMatch,
  type BrawlAction,
  type BrawlMatchState,
  type BrawlSide,
  type BrawlSnapshot,
} from "../../../shared/src/brawl.ts";

export interface ParkHooks {
  command: (op: ZooOp) => void;
  /** Shows "Rückgängig" for a moment: `back` undoes what was just done, `spent` comes back in full. */
  offerUndo: (label: string, back: ZooOp, spent: number) => void;
  undo: () => void;
  sound: (cue: Cue) => void;
  policeStatus?: () => PoliceIncidentStatus;
  onParkPoliceCalls?: (count: number) => void;
  /** Close other city panels when the gate panel opens. */
  opened: () => void;
  /** Park level open/closed (pause the city renderer, hide the city HUD). */
  mode: (open: boolean) => void;
  /** Habitat clicked inside the park: show the habitat panel (animals, shop, build mode). */
  habitat: (cell: number) => void;
  /** Animal clicked inside the park: show its card. */
  animal: (id: number) => void;
  /** Looks of the local player. */
  ownAvatar?(): AvatarConfig | undefined;
  /** All habitats at a glance. */
  zoo: () => void;
  /** Close the habitat panel (when building). */
  closeHabitat: () => void;
  /** Habitat build mode of the panel (null = off). */
  build: () => BuildState | null;
  /** Click on a grid spot of the habitat in build mode. */
  buildAt: (x: number, y: number) => void;
  endBuild: () => void;
  /** Every park frame (name tags). */
  frame: () => void;
  /** Short message in the city status line. */
  flash: (text: string) => void;
  /** Same Schieben/Drehen modes as the city HUD. */
  togglePan: () => void;
  toggleOrbit: () => void;
  /** 0.177: Multiplayer Park-Prügelei PvP sync hooks (optional in singleplayer). */
  isMulti?: () => boolean;
  localPlayer?: () => { id: string; name: string };
  brawlJoin?: (payload: { brawlId: number; x: number; z: number }) => void;
  brawlAction?: (action: BrawlAction) => void;
  brawlLeave?: () => void;
}

/** 0.138: facing names for the ↻ button (0 = toward +y, the gate side). */
const ROT_NAMES = ["Süden", "Osten", "Norden", "Westen"];

export type ParkTool = ParkBuild | "clear" | "rotate" | "coaster" | "rafting" | "pitbike" | `flat:${FlatKind}` | `bp:${string}` | `pb:${string}` | "act:artist" | "act:mascot" | null;
type StaffItem = "janitor" | "mechanic" | "act:artist" | "act:mascot";
const isAct = (tool: ParkTool): tool is "act:artist" | "act:mascot" => tool === "act:artist" || tool === "act:mascot";
const isFlat = (tool: string | null): tool is `flat:${FlatKind}` => typeof tool === "string" && tool.startsWith("flat:");
const flatKindOf = (tool: string | null): FlatKind | null => (isFlat(tool) ? (tool.slice(5) as FlatKind) : null);



type PkItem = ParkBuild | "coaster" | "rafting" | "pitbike" | `flat:${FlatKind}` | StaffItem;
/** 0.138.1: park build menu in RCT3 order (Wege → Fahrgeschäfte → Läden → Gehege → Deko → Personal), with sub-tabs. */
const TABS: { id: string; label: string; icon: string; blurb: string; items: PkItem[]; subs?: { id: string; label: string; items: PkItem[]; blueprints?: boolean }[] }[] = [
  { id: "paths", label: "Wege", icon: "path", blurb: "Fußwege ziehen (auch breit) und den Eingang setzen. Ohne Weg kommt niemand zu Ständen und Fahrgeschäften.", items: ["path", "entrance"] },
  {
    id: "rides", label: "Fahrgeschäfte", icon: "coaster", blurb: "Achterbahnen selbst bauen oder als fertige Vorlage, dazu Flatrides. Jede Fahrt braucht einen Weg zum Eingang.",
    items: ["coaster", "rafting", "pitbike", "flat:carousel", "flat:wheel", "flat:bumper", "flat:tower"],
    subs: [
      { id: "custom-coasters", label: "+ Selbst bauen", items: ["coaster", "rafting", "pitbike"] },
      { id: "prefab-coasters", label: "Vorgefertigt", items: [], blueprints: true },
      { id: "flats", label: "Flatrides", items: ["flat:carousel", "flat:wheel", "flat:bumper", "flat:tower"] },
    ],
  },
  { id: "stands", label: "Läden & Stände", icon: "food", blurb: "Essen, Getränke, Souvenirs und Toiletten. Direkt an einen Weg stellen; R dreht vor dem Bauen.", items: ["food", "drink", "souvenir", "toilet"] },
  { id: "habitat", label: "Gehege", icon: "savanne", blurb: "Tiergehege (5×5). Glückliche Tiere locken Besucher an.", items: [...HABITAT_TYPES] },
  { id: "decor", label: "Deko & Landschaft", icon: "tree", blurb: "Bänke, Mülleimer, Bäume und Blumen: halten den Park sauber und die Laune oben.", items: ["bench", "bin", "tree", "flowers"] },
  { id: "staff", label: "Personal", icon: "staff", blurb: "Hausmeister fegen, Mechaniker reparieren, Künstler und Maskottchen machen gute Laune.", items: ["janitor", "mechanic", "act:artist", "act:mascot"] },
];
const RECENT_KEY = "cityline-park-recent";
function loadRecent(): ParkTool[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === "string").slice(0, 6) as ParkTool[] : [];
  } catch {
    return [];
  }
}
function saveRecent(tools: ParkTool[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(tools));
  } catch {
    /* private mode */
  }
}
const COASTER_BLURB = "Station (3 Felder) setzen, dann die Strecke Stück für Stück bauen. Den Weg kannst du danach anlegen.";

const euro = new Intl.NumberFormat("de-DE");
const PER_DAY = DAY_TICKS / ZOO_EVERY;
const isHabitat = (kind: ParkTool): kind is HabitatType => !!kind && (HABITAT_TYPES as string[]).includes(kind);

/** Which tab (and sub-tab) offers a tool; blueprints live with the coasters. */
function tabOfTool(tool: ParkTool): { tab: string; sub?: string } | null {
  if (typeof tool !== "string") return null;
  if (tool.startsWith("bp:") || tool.startsWith("pb:")) return { tab: "rides", sub: "prefab-coasters" };
  for (const tab of TABS) {
    for (const entry of tab.subs ?? []) if ((entry.items as readonly string[]).includes(tool)) return { tab: tab.id, sub: entry.id };
    if ((tab.items as readonly string[]).includes(tool)) return { tab: tab.id };
  }
  return null;
}

const bpOf = (tool: ParkTool): Blueprint | null => (typeof tool === "string" && tool.startsWith("bp:") ? blueprintById(tool.slice(3)) : null);
const pbBpOf = (tool: ParkTool): PitbikeBlueprint | null => (typeof tool === "string" && tool.startsWith("pb:") ? pitbikeBlueprintById(tool.slice(3)) ?? null : null);
const rate = (value: number) => `${Math.round(value * 10) / 10}`.replace(".", ",");

function nameOf(kind: ParkBuild | "coaster" | "rafting" | "pitbike" | `flat:${FlatKind}` | StaffItem): string {
  if (kind === "coaster") return "Achterbahn";
  if (kind === "rafting") return "Wasser-Rafting";
  if (kind === "pitbike") return "Pitbike-Strecke";
  if (isFlat(kind)) return FLAT_INFO[flatKindOf(kind)!].name;
  if (kind === "janitor") return "Hausmeister";
  if (kind === "mechanic") return "Mechaniker";
  if (kind === "act:artist" || kind === "act:mascot") return ACT_INFO[kind.slice(4) as ActKind].name;
  return isHabitat(kind) ? HABITAT_INFO[kind].short : PARK_INFO[kind as ParkObject].name;
}
function costOf(kind: ParkBuild | "coaster" | "rafting" | "pitbike" | `flat:${FlatKind}` | StaffItem): number {
  if (kind === "coaster" || kind === "rafting") return STATION_COST;
  if (kind === "pitbike") return PITBIKE_START_COST;
  if (isFlat(kind)) return FLAT_INFO[flatKindOf(kind)!].cost;
  if (kind === "janitor") return JANITOR.cost;
  if (kind === "mechanic") return MECH.cost;
  if (kind === "act:artist" || kind === "act:mascot") return ACT_INFO[kind.slice(4) as ActKind].cost;
  return isHabitat(kind) ? HABITAT_COST[kind] : PARK_INFO[kind as ParkObject].cost;
}
/** Model picture of a build card (made by scripts/karten-bilder.mts). */
const cardImage = (kind: string): string => `<img class="pk-bild" src="${BASE_URL}karten/pk_${kind.replace(":", "_")}.webp" alt="" width="80" height="80" loading="lazy" decoding="async" draggable="false">`;
function setHtml(el: HTMLElement, html: string): void {
  // 0.137: keeps scroll positions and waits while a strip is being scrolled.
  setStableHtml(el, html, drawn);
}

/** Five drawn stars, filled in halves (no emoji). */
function starRow(value: number, size: number): string {
  let out = `<span class="st-row" role="img" aria-label="${String(value).replace(".", ",")} von 5 Sternen">`;
  for (let i = 0; i < 5; i += 1) {
    const fill = Math.max(0, Math.min(1, value - i));
    out += `<span class="st" style="width:${size}px;height:${size}px"><span class="st-off">${fbIcon("star", size)}</span>${fill > 0 ? `<span class="st-on" style="width:${fill * 100}%">${fbIcon("star", size)}</span>` : ""}</span>`;
  }
  return `${out}</span>`;
}


const pkIcon = (body: string): string => `<svg class="pk-si" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const PK_STAT_ICON = {
  visitors: pkIcon(`<circle cx="9" cy="8" r="2.6"/><circle cx="16.5" cy="9" r="2.1"/><path d="M3.8 19c.8-2.8 2.6-4.3 5.2-4.3s4.4 1.5 5.2 4.3"/><path d="M13.6 19c.6-2.1 1.8-3.3 3.8-3.3 1.6 0 2.8.8 3.4 2.3"/>`),
  happy: pkIcon(`<circle cx="12" cy="12" r="8.5"/><path d="M8.4 14c1 2.4 6.2 2.4 7.2 0"/><path d="M9 9.6h.01M15 9.6h.01" stroke-width="2.6"/>`),
  day: pkIcon(`<path d="M4 17l5-5 3.5 3.5L20 8"/><path d="M15 8h5v5"/>`),
  funds: pkIcon(`<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5"/><path d="M5 11.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5"/>`),
};
const WEATHER_ICON = {
  clear: `<svg class="weather-icon weather-clear" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>`,
  cloud: `<svg class="weather-icon weather-cloud" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.5 1.6A3.5 3.5 0 0 0 7 17Z"/></svg>`,
  rain: `<svg class="weather-icon weather-rain" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.5 1.6A3.5 3.5 0 0 0 7 15Z"/><path d="M9 17v3M12 16.5v3M15 17v3"/></svg>`,
  night: `<svg class="weather-icon weather-night" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M15 3.5A7.5 7.5 0 1 0 20.5 13 6.2 6.2 0 0 1 15 3.5Z"/></svg>`,
} as const;

export class ParkView {
  private readonly gate: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly fx: HTMLElement;
  private readonly chips: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly build: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly toast: HTMLElement;
  private scene: ParkScene | null = null;
  private city: CityState | null = null;
  private gateCell = -1;
  private tab = "habitat";
  /** 0.138.1: sub-tab inside a category (Achterbahnen / Flatrides), fold state and recently built tools. */
  private subTab = "";
  private folded = false;
  private recentTools: ParkTool[] = loadRecent();
  /** Last janitor/act counts drawn in the Personal tab (refresh the bar when they change). */
  private staffKey = "";
  private tool: ParkTool = null;
  /** Breiter Weg: paths are laid two tiles wide. */
  private wide = false;
  private hover = -1;
  private drag: { start: number; tile: number } | null = null;
  /** 0.139: placement waits for "✓ Bauen" — the spot (or dragged range) being previewed. */
  private pending: { start: number; end: number } | null = null;
  /** 0.139: "Verschieben" — the stand/bench/ride being moved (same preview + confirm). */
  private moving: { from: number; kind: ParkObject | null; flat: FlatKind | null; id: number } | null = null;
  private confirmBar: BuildConfirmBar | null = null;
  private movePick = false;
  private pan: { x: number; y: number; moved: boolean; orbit: boolean; touch: boolean; armed: boolean; holdX: number; holdY: number } | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** Two-finger gesture (incremental pinch/twist/tilt/pan, shared with the city). */
  private readonly twoFinger = new TwoFingerTracker();
  private readonly touchPoints: TouchPoint[] = [];
  private readonly keys = new Set<string>();
  private readonly counters = { buys: 0, looks: 0, coins: 0, money: 0, sits: 0, rides: 0, refused: 0 };
  private coins = 0;
  private toastTimer = 0;
  private statsOpen = false;
  /** Feedback board: open, category filter, and the ring that shows a located spot. */
  private boardOpen = false;
  private boardFilter: FbCategory | "all" = "all";
  private boardPick: FbPick | null = null;
  private readonly staffPanel: StaffPanel;
  private staffNoteTick = 0;
  /** Park rating and goals panel; `seenMilestones` is what the toast already told (null until the first state). */
  private goalsOpen = false;
  private seenMilestones: number | null = null;
  private goals!: HTMLElement;
  private starsTop!: HTMLElement;
  private readonly board: HTMLElement;
  /** First-person walk through the park ("Zu Fuß"). */
  private readonly walk: WalkMode;
  private planeActive = false;
  private readonly walkStart: WalkStartBanner;
  /** If the current ride started from Zu Fuß, hop back onto a path at the station when it ends. */
  private resumeWalk: { x: number; z: number; yaw: number; id: number } | null = null;
  private ping: { el: HTMLElement; x: number; z: number; until: number } | null = null;
  /** Dims everything but the habitat in build mode (CSS clip-path hole, works in every style). */
  private readonly dim: HTMLElement;
  /** Hovered grid spot in build mode. */
  private spot: { x: number; y: number } | null = null;
  /** Roller coaster and stand panel (ratings, state, prices, track editor). */
  readonly ridePanel: RidePanel;
  readonly pitbikePanel: PitbikePanel;
  private readonly pitbikeRide = new PitbikeRide();
  private pendingPitbikeStart = -1;
  /** Gäste anklicken: the guest window and the follow camera. */
  readonly guestPanel: GuestPanel;
  private readonly brawlUi: BrawlOverlay;
  private brawlMatch: BrawlMatchState | null = null;
  private brawlLocalSide: BrawlSide = "A";
  private brawlNetMode = false;
  private brawlLastSfxSeq = 0;
  private brawlRemoteSnap: BrawlSnapshot | null = null;
  /** Preferred station direction (R turns); the ghost picks the first that fits. */
  private stationDir = 0;
  /** 0.138: facing for the next stand/bench/flat ride (null = automatically toward the path). */
  private buildRot: number | null = null;
  private pendingBp = false;
  private bpKey = "";
  /** Station just placed: open its editor when it shows up in the state. */
  private pendingStation = -1;
  private pendingFlat = -1;
  private previewKey = "";
  /** Compact: long-press opens a Zu Fuß context menu. */
  private readonly walkMenu = new MapContextMenu();
  private walkHoldTimer = 0;
  private walkHoldId = -1;
  private walkHoldX = 0;
  private walkHoldY = 0;
  private walkHoldTile = -1;
  /** Swallow the click that would follow a long-press menu open. */
  private walkMenuArmed = false;
  /** 0.140: long-press move in progress (finger still down, object follows it). */
  private longMove: { id: number; from: number } | null = null;
  private readonly rideHud: HTMLElement;
  private readonly rideCamBtn: HTMLElement;
  private readonly ridePhoto: RidePhoto;
  private readonly hands: HandsUp;
  /** Coop peers (for Mitfahrer seats + nametags). */
  private peers: { id: string; name: string; slot: number; rideId: number; rideSeat: number }[] = [];
  private selfId = "";
  private selfName = "Spieler";
  private selfSlot = 0;
  private selfAvatar: AvatarConfig | undefined;
  /** Short reactions over visitors (ride moods, "too expensive"). */
  /** For the habitat panel: camera, build mode, selection, reactions. */
  readonly bridge: ZooPark = {
    focusHabitat: (cell) => {
      const scene = this.scene;
      if (!scene) return;
      const at = habitatWorld(cell);
      const close = window.innerWidth < 700 ? 27 : 22;
      scene.flyTo(at.x, at.z, Math.min(scene.distance, this.hooks.build() ? close - 3 : close));
    },
    focusAnimal: (id) => {
      const scene = this.scene;
      const pose = scene?.zoo.poses.get(id);
      if (!scene || !pose) return;
      scene.flyTo(pose.x, pose.z, Math.min(scene.distance, window.innerWidth < 700 ? 20 : 16));
    },
    setBuild: (state) => {
      const zoo = this.zoo();
      this.scene?.setBuildGrid(state ? state.cell : null, state && zoo ? habitatAt(zoo, state.cell)?.type : undefined);
      this.overlay.classList.toggle("zoo-build", !!state);
      if (!state) this.spot = null;
      this.buildPreview();
      this.renderHint();
    },
    select: (id) => this.scene?.select(id),
    react: (id, kind) => this.scene?.react(id, kind),
    layout: () => requestAnimationFrame(() => this.updateInset()),
    animalScreen: (id) => this.scene?.animalScreen(id) ?? null,
  };

  constructor(private readonly hooks: ParkHooks) {
    this.gate = document.createElement("aside");
    this.gate.id = "park-gate";
    this.gate.hidden = true;
    this.gate.setAttribute("aria-label", "Erlebnispark");
    this.gate.addEventListener("click", (event) => this.onAction(event));

    this.overlay = document.createElement("section");
    this.overlay.id = "park-view";
    this.overlay.hidden = true;
    this.overlay.innerHTML = drawn(`
      <canvas id="park-canvas"></canvas>
      <div id="pk-dim" hidden></div>
      <div id="park-fx"></div>
      <div class="pk-loading" role="status" hidden><b>Erlebnispark</b><span>Die Tore werden aufgeschlossen …</span></div>
      <header class="pk-top">
        <div class="pk-top-row">
          <button type="button" class="zi-back pk-back" data-act="back" aria-label="Zur Stadt" title="Zur Stadt"><span aria-hidden="true">←</span><b>Stadt</b></button>
          <div class="pk-chips" id="pk-chips"></div>
          ${isDevUiEnabled() ? '<button type="button" class="pk-brawl-btn" data-act="test-brawl" aria-label="Streit testen" title="Streit testen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.8 19.5h18.4Z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.8" r="0.9"/></svg></button>' : ""}
          <button type="button" class="pk-statbtn pk-menubtn" data-act="topmenu" aria-expanded="false" aria-label="Park-Menü" title="Park-Menü"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
        </div>
        <div class="pk-menu" id="pk-menu" hidden>
          <p class="pk-menu-name"><small>Erlebnispark</small><b id="pk-name">Erlebnispark</b></p>
          <div class="pk-menu-grid">
            <button type="button" class="pk-statbtn" data-act="zoo" aria-label="Alle Gehege und Tiere">${speciesIcon("giraffe", 18)} <span>Mein Zoo</span></button>
            <button type="button" class="pk-statbtn pk-cambtn" data-act="pan" aria-pressed="false" title="Verschieben (wie in der Stadt)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg> <span>Schieben</span></button>
            <button type="button" class="pk-statbtn pk-cambtn" data-act="orbit" aria-pressed="false" title="Drehen (wie in der Stadt)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5"/></svg> <span>Drehen</span></button>
            <button type="button" class="pk-statbtn" data-act="stats" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/></svg> <span>Statistik</span></button>
            <button type="button" class="pk-statbtn pk-starbtn" data-act="goals" aria-expanded="false" aria-label="Parkwertung und Ziele" title="Parkwertung und Ziele"><span class="pk-stars" id="pk-stars-top"></span><span>Ziele</span></button>
            <button type="button" class="pk-statbtn pk-walkbtn" data-act="walk" aria-label="Zu Fuß durch den Park" title="Zu Fuß durch den Park (Ego-Ansicht)">${fbIcon("walk", 18)} <span>Zu Fuß</span></button>
            <button type="button" class="pk-statbtn pk-fbbtn" data-act="board" aria-expanded="false" aria-label="Feedback-Tafel">${fbIcon("board", 18)} <span>Feedback</span></button>
            ${isDevUiEnabled() ? '<button type="button" class="pk-statbtn pk-devbtn" data-act="dev" aria-label="Dev-Menü" title="Dev-Menü: Empfindlichkeit, Stats, Tageszeit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6.1 6.1l1.6 1.6M16.3 16.3l1.6 1.6M6.1 17.9l1.6-1.6M16.3 7.7l1.6-1.6"/></svg> <span>Dev</span></button>' : ""}
          </div>
        </div>
      </header>
      <aside class="pk-stats" id="pk-stats" hidden></aside>
      <aside class="pk-fb" id="pk-fb" hidden aria-label="Feedback-Tafel"></aside>
      <aside class="pk-fb pk-goals" id="pk-goals" hidden aria-label="Parkwertung und Ziele"></aside>
      <p class="pk-hint" id="pk-hint"></p>
      <div class="pk-zoom" role="group" aria-label="Zoom">
        <button type="button" data-act="zoom-in" title="Heranzoomen" aria-label="Heranzoomen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
        <button type="button" data-act="zoom-out" title="Wegzoomen" aria-label="Wegzoomen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button>
      </div>
      <nav class="pk-build" id="pk-build" aria-label="Im Erlebnispark bauen"></nav>
      <p class="zi-toast pk-toast" id="pk-toast" role="status" hidden></p>
      <div id="ride-hud" hidden><span class="rh-ic">${toolIcon("coaster", 24)}</span><b id="rh-name">Achterbahn</b><span id="rh-speed">0 km/h</span><span id="rh-g">1,0 G</span><button type="button" data-act="ride-exit">Aussteigen</button></div>
      <button type="button" id="ride-cam" data-act="ride-cam" hidden aria-label="Kamera wechseln (C)"><span class="rc-ic">${fbIcon("camera", 26)}</span><span class="rc-text"><small>Kamera <kbd>C</kbd></small><b id="rc-name">Im Sitz</b></span></button>`);
    this.overlay.addEventListener("click", (event) => this.onAction(event));
    // Close the top-bar menu on a tap outside it (capture: runs before the canvas handles the tap).
    this.overlay.addEventListener("pointerdown", (event) => {
      const menu = this.overlay.querySelector<HTMLElement>("#pk-menu");
      if (!menu || menu.hidden) return;
      const target = event.target as HTMLElement;
      if (target.closest("#pk-menu") || target.closest('[data-act="topmenu"]')) return;
      this.toggleTopMenu(false);
    }, true);
    this.fx = this.overlay.querySelector("#park-fx") as HTMLElement;
    this.chips = this.overlay.querySelector("#pk-chips") as HTMLElement;
    this.stats = this.overlay.querySelector("#pk-stats") as HTMLElement;
    this.board = this.overlay.querySelector("#pk-fb") as HTMLElement;
    this.goals = this.overlay.querySelector("#pk-goals") as HTMLElement;
    this.starsTop = this.overlay.querySelector("#pk-stars-top") as HTMLElement;
    this.build = this.overlay.querySelector("#pk-build") as HTMLElement;
    this.hint = this.overlay.querySelector("#pk-hint") as HTMLElement;
    this.toast = this.overlay.querySelector("#pk-toast") as HTMLElement;
    this.dim = this.overlay.querySelector("#pk-dim") as HTMLElement;
    this.rideHud = this.overlay.querySelector("#ride-hud") as HTMLElement;
    this.ridePhoto = new RidePhoto(this.overlay);
    this.rideCamBtn = this.overlay.querySelector("#ride-cam") as HTMLElement;
    this.hands = new HandsUp(this.overlay, (() => { try { return window.localStorage; } catch { return null; } })());
    this.ridePanel = new RidePanel({
      command: (op) => this.hooks.command(op),
      sound: (cue) => this.hooks.sound(cue),
      ride: (id) => this.startRide(id),
      piece: () => this.editorPreview(),
      layout: (open) => {
        if (open) {
          this.hooks.closeHabitat();
          this.pitbikePanel.hide();
          if (this.tool) this.setTool(null);
        }
        this.previewKey = "~";
        this.editorPreview();
        this.renderHint();
        requestAnimationFrame(() => this.updateInset());
      },
    });
    this.ridePanel.onMove = (tile) => this.startMove(tile);
    this.pitbikePanel = new PitbikePanel({
      command: (op) => this.hooks.command(op),
      sound: (cue) => this.hooks.sound(cue),
      drive: (id) => this.startPitbikeDrive(id),
      layout: (open) => {
        if (open) {
          this.hooks.closeHabitat();
          this.guestPanel.hide();
        }
        document.body.dataset.ridePanel = open || this.ridePanel.open ? "on" : "off";
        this.renderHint();
        requestAnimationFrame(() => this.updateInset());
      },
    });
    this.guestPanel = new GuestPanel({
      sound: (cue) => this.hooks.sound(cue),
      calmBrawl: (brawlId) => {
        if (!this.scene) return;
        if (this.scene.calmBrawl(brawlId)) {
          this.showBrawlNotice("Streit geschlichtet – die Besucher beruhigen sich.");
          this.hooks.onParkPoliceCalls?.(this.scene.activeParkPoliceCalls());
        }
      },
      callPolice: (brawlId) => {
        if (!this.scene || !this.city) return;
        const cap = policeCapacity(this.city);
        if (cap.stations === 0) {
          this.showBrawlNotice("Keine Polizeiwache in der Stadt – baue zuerst eine Polizeiwache.");
          this.hooks.onParkPoliceCalls?.(1);
          return;
        }
        const status = this.hooks.policeStatus?.();
        const used = (status?.activeAccidents ?? 0) + (status?.activeParkCalls ?? 0);
        if (used >= cap.totalUnits) {
          this.showBrawlNotice("Polizei überlastet – alle Streifen sind im Einsatz.");
          return;
        }
        if (this.scene.dispatchPoliceToBrawl(brawlId)) {
          this.showBrawlNotice("Stadt-Polizei gerufen – Einsatzkraft eilt in den Park!");
          this.hooks.onParkPoliceCalls?.(this.scene.activeParkPoliceCalls());
        }
      },
      follow: () => {},
      ego: (on) => {
        if (on) return;
        this.endGuestEgo();
      },
      closed: () => {
        this.endGuestEgo();
        this.scene?.selectGuest(-1);
      },
    });
    this.brawlUi = new BrawlOverlay(this.overlay, {
      onCalm: (brawlId) => {
        if (!this.scene) return;
        if (this.scene.calmBrawl(brawlId)) {
          this.showBrawlNotice("Streit geschlichtet – die Besucher beruhigen sich.");
          this.hooks.onParkPoliceCalls?.(this.scene.activeParkPoliceCalls());
        }
      },
      onPolice: (brawlId) => {
        if (!this.scene || !this.city) return;
        const cap = policeCapacity(this.city);
        if (cap.stations === 0) {
          this.showBrawlNotice("Keine Polizeiwache in der Stadt – baue zuerst eine Polizeiwache.");
          this.hooks.onParkPoliceCalls?.(1);
          return;
        }
        const status = this.hooks.policeStatus?.();
        const used = (status?.activeAccidents ?? 0) + (status?.activeParkCalls ?? 0);
        if (used >= cap.totalUnits) {
          this.showBrawlNotice("Polizei überlastet – alle Streifen sind im Einsatz.");
          return;
        }
        if (this.scene.dispatchPoliceToBrawl(brawlId)) {
          this.showBrawlNotice("Stadt-Polizei gerufen – Einsatzkraft eilt in den Park!");
          this.hooks.onParkPoliceCalls?.(this.scene.activeParkPoliceCalls());
        }
      },
      onFight: (info) => this.startBrawlMinigame(info),
      onAction: (action) => this.handleBrawlInput(action),
      onExit: () => this.exitBrawlMinigame(),
      onJoinRemotePvP: (snap) => this.joinRemotePvPBrawl(snap),
    });
    this.walk = new WalkMode({
      eye: WALK_EYE,
      speed: PARK_WALK_SPEED,
      canvas: () => this.overlay.querySelector<HTMLCanvasElement>("#park-canvas"),
      blocked: (x, z) => {
        const stuff = this.scene?.walkGrid;
        return !stuff || parkBlocked(stuff.grid, stuff.posts, x, z);
      },
      groundY: () => 0,
      pose: (x, y, z, yaw, pitch) => this.scene?.setWalkPose(x, y, z, yaw, pitch),
      rescue: (x, z) => {
        const stuff = this.scene?.walkGrid;
        if (!stuff) return null;
        const tx = Math.floor((x + PARK_HALF_WORLD) / PARK_TILE);
        const ty = Math.floor((z + PARK_HALF_WORLD) / PARK_TILE);
        // Only when the feet leave the path (a stand was built on us). Edge overlap is handled by sliding.
        if (tx >= 0 && ty >= 0 && tx < PARK_SIZE && ty < PARK_SIZE && walkable(stuff.grid[ty * PARK_SIZE + tx])) return null;
        return parkStart(stuff.grid, stuff.posts, x, z);
      },
      body: () => (this.scene ? { parent: this.scene.scene, avatar: this.hooks.ownAvatar?.() ?? defaultAvatarForSeed("park") } : null),
      solid: (x, z) => this.scene?.solidAt(x, z, true) ?? true,
      pick: (x, y) => this.walkAct(x, y),
      escape: () => this.walkEscape(),
      ended: () => {
        this.scene?.endWalk();
        this.overlay.classList.remove("walking");
        this.updateInset();
        this.renderHint();
      },
    }, "park");
    this.walkStart = new WalkStartBanner({
      defaultLabel: "Am Eingang starten",
      onDefault: () => this.enterWalkDefault(),
      onCancel: () => this.cancelWalkStart(),
    });
    document.body.append(this.gate, this.overlay, this.ridePanel.el, this.pitbikePanel.el, this.guestPanel.el);
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (event) => {
      if (!this.scene) return;
      if (this.walk.active || this.planeActive) {
        // Walk / plane mode owns WASD/Esc (capture). Still block city hotkeys from reaching Game.
        event.stopImmediatePropagation();
        return;
      }
      const focus = event.target as HTMLElement | null;
      if (focus && (focus.tagName === "INPUT" || focus.tagName === "TEXTAREA" || focus.tagName === "SELECT" || focus.isContentEditable)) return;
      // The city is hidden while the park is open: its shortcuts must not act behind the park.
      event.stopImmediatePropagation();
      // 0.138 (RCT3): Backspace closes the top-most window like Esc, but never leaves the park.
      if (event.key === "Escape" || (event.key === "Backspace" && !this.ridePanel.editing)) {
        // One step per press: brawl → start pick → ride → editor → tool → statistics → panels → back to the city.
        event.preventDefault();
        if (this.brawlMatch) this.exitBrawlMinigame();
        else if (this.brawlUi.isChoiceOpen()) this.brawlUi.hideChoice();
        else if (this.pending || this.moving) this.cancelPending();
        else if (this.walkMenu.open) this.walkMenu.hide();
        else if (this.walkStart.open) this.cancelWalkStart();
        else if (this.scene.ridingId >= 0) this.stopRide();
        else if (this.ridePanel.editing) this.ridePanel.setEditing(false);
        else if (this.tool) this.setTool(null);
        else if (this.ridePanel.open) this.ridePanel.hide();
        else if (this.pitbikePanel.open) this.pitbikePanel.hide();
      else if (this.guestPanel.open) this.guestPanel.hide();
        else if (this.goalsOpen) this.toggleGoals(false);
        else if (this.boardOpen) this.toggleBoard(false);
        else if (this.statsOpen) this.toggleStats(false);
        else if (document.body.dataset.zoo === "on") this.hooks.closeHabitat();
        else if (event.key === "Escape") {
          // Leaving takes a second press: the first one often just meant "close this"
          if (event.repeat) return;
          if (performance.now() - this.leaveAskedAt < 2500) this.close();
          else {
            this.leaveAskedAt = performance.now();
            this.hooks.flash("Nochmal Esc drücken: zurück in die Stadt");
          }
        }
        return;
      }
      if (event.code === "KeyZ" && (event.ctrlKey || event.metaKey) && !this.ridePanel.editing) {
        event.preventDefault();
        if (!event.repeat) this.hooks.undo();
        return;
      }
      if (event.key === "Enter" && this.pending && !this.ridePanel.editing) {
        event.preventDefault();
        this.commitPending();
        return;
      }
      if (this.ridePanel.editing && this.ridePanel.handleEditorKey(event)) return;
      // 0.138 (RCT3): P pauses / resumes (room speed, server-side via the Zeitleiste).
      if (event.code === "KeyP" && !event.repeat && !event.ctrlKey && !event.metaKey) {
        const paused = document.body.dataset.speed === "0";
        document.querySelector<HTMLButtonElement>(`#timebar [data-speed="${paused ? "1" : "0"}"]`)?.click();
        return;
      }
      // 0.138 (RCT3): Z turns the object being placed, like R.
      const turnKey = event.code === "KeyR" || event.code === "KeyZ";
      if (turnKey && (this.tool === "coaster" || this.tool === "rafting" || bpOf(this.tool))) {
        this.stationDir = (this.stationDir + 1) % 4;
        this.preview();
      } else if (turnKey && (this.rotatesTool() || this.moving)) {
        this.turnBuild();
      }
      if (this.scene.ridingId >= 0) {
        if (event.code === "Space" && this.scene.rideCamIndex === 0 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          if (!event.repeat) this.hands.press();
          return;
        }
        if (event.code === "KeyC" && !event.repeat && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          this.cycleRideCam();
        }
        return;
      }
      if (event.code === "KeyQ") this.scene.rotate(0.18);
      if (event.code === "KeyE") this.scene.rotate(-0.18);
      this.keys.add(event.code);
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
      // A focused button must not be "clicked" by the Space that raised the hands.
      if (event.code === "Space" && this.scene && this.scene.ridingId >= 0) event.preventDefault();
    });
    this.staffPanel = new StaffPanel({
      command: (op) => {
        this.hooks.command(op);
        if (op.op === "mech" && op.hire) this.hireFx("mechanic");
      },
      sound: (cue) => this.hooks.sound(cue),
      locate: (role, name) => this.locateStaff(role, name),
      // 0.143: closing the window with its × must also bring the build bar back (it was left hidden).
      layout: () => {
        this.overlay.classList.toggle("staff-on", this.staffPanel.open);
        requestAnimationFrame(() => this.updateInset());
      },
      tick: () => this.city?.tick ?? 0,
      hireJanitor: () => {
        this.hooks.command({ op: "janitor", hire: true });
        this.renderBuild();
        this.hooks.sound("place");
        this.hireFx("janitor");
      },
      placeAct: (kind) => {
        this.setTool(this.tool === (`act:${kind}` as ParkTool) ? null : (`act:${kind}` as ParkTool));
        this.hooks.sound("click");
      },
      postJob: (role) => {
        if (role === "ranger") return;
        this.hooks.command({ op: "spost", role });
        this.renderBuild();
        this.hooks.sound("click");
      },
      tool: () => this.tool,
    });
    this.overlay.append(this.staffPanel.el);
  }

  get isOpen(): boolean {
    return this.scene !== null;
  }

  get gateOpen(): boolean {
    return !this.gate.hidden;
  }

  /** Coop: short label + focus key so partners see the open ride menu / tool. */
  activity(): { doing: string; focus: string } {
    if (!this.scene) {
      if (!this.gate.hidden) return { doing: "Park-Tor", focus: "gate" };
      return { doing: "", focus: "city" };
    }
    const zoo = this.zoo();
    if (this.scene.ridingId >= 0) {
      const ride = zoo?.coasters?.find((entry) => entry.id === this.scene!.ridingId)
        ?? zoo?.flats?.find((entry) => entry.id === this.scene!.ridingId);
      return { doing: ride ? `Mitfahren · ${ride.name}` : "Mitfahren", focus: `coaster:${this.scene.ridingId}` };
    }
    if (this.walk.active) return { doing: "Zu Fuß im Park", focus: "park" };
    const panel = this.ridePanel.activity();
    if (panel) return panel;
    if (this.hooks.build()) return { doing: "Gehege einrichten", focus: "park" };
    if (this.boardOpen) return { doing: "Gästebuch", focus: "park" };
    if (this.goalsOpen) return { doing: "Park-Ziele", focus: "park" };
    if (this.tool) {
      const flat = flatKindOf(this.tool);
      if (flat) return { doing: `Baut ${FLAT_INFO[flat].name}`, focus: "park" };
      if (this.tool === "coaster" || this.tool === "rafting" || bpOf(this.tool)) return { doing: this.tool === "rafting" ? "Baut Wasserrafting" : "Baut Achterbahn", focus: "park" };
      if (isHabitat(this.tool)) return { doing: `Baut ${HABITAT_INFO[this.tool].name}`, focus: "park" };
      if (isAct(this.tool)) return { doing: `Stellt ${ACT_INFO[this.tool.slice(4) as ActKind].name} auf`, focus: "park" };
      if (this.tool === "path") return { doing: "Baut Wege", focus: "park" };
      if (this.tool === "clear") return { doing: "Abriss im Park", focus: "park" };
      if (this.tool === "rotate") return { doing: "Dreht Gebäude im Park", focus: "park" };
      if (this.tool in PARK_INFO) return { doing: `Baut ${PARK_INFO[this.tool as ParkObject].name}`, focus: "park" };
      return { doing: "Baut im Park", focus: "park" };
    }
    return { doing: "Im Park", focus: "park" };
  }

  private readonly peerMarks = new Map<string, { el: HTMLElement; x: number; z: number }>();

  /** Show what coop partners are looking at (open ride menus) as labels in the park. */
  setPeerActivity(peers: { id: string; name: string; doing: string; focus: string }[]): void {
    if (!this.scene) {
      for (const mark of this.peerMarks.values()) mark.el.remove();
      this.peerMarks.clear();
      return;
    }
    const zoo = this.zoo();
    const kept = new Set<string>();
    for (const peer of peers) {
      if (!peer.doing || !peer.focus) continue;
      const [kind, raw] = peer.focus.split(":");
      const id = Number(raw);
      let x = 0;
      let z = 0;
      if (kind === "flat" && Number.isFinite(id)) {
        const flat = zoo?.flats?.find((entry) => entry.id === id);
        if (!flat) continue;
        ({ x, z } = tileWorld(flat.tile));
      } else if (kind === "coaster" && Number.isFinite(id)) {
        const coaster = zoo?.coasters?.find((entry) => entry.id === id);
        if (!coaster) continue;
        ({ x, z } = tileWorld(coaster.station));
      } else if (kind === "stand" && Number.isFinite(id)) {
        ({ x, z } = tileWorld(id));
      } else if (kind === "gate" && zoo?.park) {
        ({ x, z } = tileWorld(zoo.park.entrance));
      } else continue;
      kept.add(peer.id);
      let mark = this.peerMarks.get(peer.id);
      if (!mark) {
        const el = document.createElement("div");
        el.className = "pk-peer";
        el.setAttribute("aria-hidden", "true");
        this.overlay.append(el);
        mark = { el, x, z };
        this.peerMarks.set(peer.id, mark);
      }
      mark.x = x;
      mark.z = z;
      mark.el.textContent = `${peer.name}: ${peer.doing}`;
    }
    for (const [id, mark] of this.peerMarks) {
      if (kept.has(id)) continue;
      mark.el.remove();
      this.peerMarks.delete(id);
    }
  }

  private placePeerMarks(): void {
    const scene = this.scene;
    if (!scene) return;
    for (const mark of this.peerMarks.values()) {
      const p = scene.project(mark.x, 2.4, mark.z);
      mark.el.hidden = p.behind;
      if (p.behind) continue;
      mark.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -120%)`;
    }
  }

  private zoo(): ZooState | null {
    return this.city?.progress?.zoo ?? null;
  }

  // ------------------------------------------------------------ gate panel (city)

  // ------------------------------------------------------------ 0.177 Park-Prügelei & Multiplayer PvP

  private openBrawlChoice(info: { id: number; x: number; z: number; participantIds: number[]; policeDispatched: boolean; policeArrived: boolean }): void {
    const cap = this.city ? policeCapacity(this.city) : { stations: 0, totalUnits: 0 };
    const pStat = this.hooks.policeStatus?.();
    const usedUnits = (pStat?.activeAccidents ?? 0) + (pStat?.activeParkCalls ?? 0);
    const remote = this.brawlRemoteSnap;
    const meId = this.hooks.localPlayer?.().id ?? "";
    const pvpJoinable = Boolean(
      this.hooks.isMulti?.()
      && remote
      && remote.phase !== "finished"
      && remote.fighters.B.playerId === null
      && remote.fighters.A.playerId !== meId,
    );
    this.brawlUi.showChoice({
      brawlId: info.id,
      x: info.x,
      z: info.z,
      participants: info.participantIds.length,
      hasPoliceStation: cap.stations > 0,
      policeOverloaded: cap.stations > 0 && usedUnits >= cap.totalUnits && !info.policeDispatched,
      policeDispatched: info.policeDispatched,
      policeArrived: info.policeArrived,
      pvpJoinable,
      pvpHostName: pvpJoinable ? remote?.fighters.A.name : undefined,
    });
  }

  private startBrawlMinigame(info: BrawlChoiceInfo): void {
    if (!this.scene) return;
    this.walk.exit();
    this.stopRide();
    this.guestPanel.hide();
    this.ridePanel.hide();
    this.pitbikePanel.hide();
    this.pitbikeRide.stop(true);
    this.hooks.closeHabitat();
    this.setTool(null);

    const isMulti = Boolean(this.hooks.isMulti?.());
    const me = this.hooks.localPlayer?.() ?? { id: "", name: "Du" };
    this.brawlNetMode = isMulti;
    this.brawlLocalSide = info.pvpJoinable ? "B" : "A";
    this.brawlLastSfxSeq = 0;

    if (isMulti && this.hooks.brawlJoin) {
      const match = createBrawlMatch({
        brawlId: info.brawlId,
        x: info.x,
        z: info.z,
        playerAId: info.pvpJoinable ? (this.brawlRemoteSnap?.fighters.A.playerId ?? "host") : me.id,
        playerAName: info.pvpJoinable ? (this.brawlRemoteSnap?.fighters.A.name ?? "Freund") : me.name,
        playerBId: info.pvpJoinable ? me.id : null,
        playerBName: info.pvpJoinable ? me.name : "Park-Raufbold",
      });
      this.brawlMatch = match;
      this.scene.startBrawlFight(match, this.brawlLocalSide);
      this.brawlUi.showFight();
      this.overlay.classList.add("brawl-fight-on");
      document.body.dataset.brawl = "1";
      this.hooks.sound("bell");
      this.hooks.brawlJoin({ brawlId: info.brawlId, x: info.x, z: info.z });
      return;
    }

    const match = createBrawlMatch({
      brawlId: info.brawlId,
      x: info.x,
      z: info.z,
      playerAId: "local",
      playerAName: me.name || "Du",
      playerBId: null,
      playerBName: "Park-Raufbold",
    });
    this.brawlMatch = match;
    this.scene.startBrawlFight(match, "A");
    this.brawlUi.showFight();
    this.overlay.classList.add("brawl-fight-on");
    document.body.dataset.brawl = "1";
    this.hooks.sound("bell");
  }

  private handleBrawlInput(action: BrawlAction): void {
    if (!this.brawlMatch || this.brawlMatch.phase === "finished") return;
    if (action === "dodgeL" || action === "dodgeR") this.hooks.sound("whoosh");
    if (this.brawlNetMode && this.hooks.brawlAction) {
      this.hooks.brawlAction(action);
      return;
    }
    applyBrawlAction(this.brawlMatch, this.brawlLocalSide, action);
  }

  private stepActiveBrawl(dt: number): void {
    if (!this.brawlMatch || !this.scene) return;
    if (!this.brawlNetMode) {
      stepBrawlMatch(this.brawlMatch, dt);
    }
    this.playBrawlEventSfx(this.brawlMatch);
    this.scene.setBrawlFightState(this.brawlMatch, this.brawlLocalSide);
    this.brawlUi.updateFight(this.brawlMatch, this.brawlLocalSide, dt);
  }

  private playBrawlEventSfx(match: BrawlMatchState): void {
    const ev = match.lastEvent;
    if (!ev || ev.seq === this.brawlLastSfxSeq) return;
    this.brawlLastSfxSeq = ev.seq;
    if (ev.kind === "hit") this.hooks.sound("punch");
    else if (ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "guardBreak") this.hooks.sound("heavyPunch");
    else if (ev.kind === "block") this.hooks.sound("block");
    else if (ev.kind === "perfectDodge") this.hooks.sound("whoosh");
    else if (ev.kind === "ko") {
      this.hooks.sound("heavyPunch");
      this.hooks.sound("bell");
    }
  }

  private exitBrawlMinigame(silent = false): void {
    const prev = this.brawlMatch;
    if (!prev) return;
    const brawlId = prev.brawlId;
    if (this.brawlNetMode && this.hooks.brawlLeave) {
      this.hooks.brawlLeave();
    } else if (prev.phase !== "finished") {
      forfeitBrawlFighter(prev, this.brawlLocalSide);
    }
    this.brawlMatch = null;
    this.brawlNetMode = false;
    this.brawlUi.hideFight();
    this.overlay.classList.remove("brawl-fight-on");
    delete document.body.dataset.brawl;
    this.scene?.stopBrawlFight(brawlId);
    if (!silent) {
      this.showBrawlNotice("Streit im Park beendet – alle Besucher beruhigen sich.");
    }
  }

  /** 0.177: Called by Game.ts when a multiplayer "brawlState" arrives from the server. */
  receiveNetBrawl(snap: BrawlSnapshot | null): void {
    this.brawlRemoteSnap = snap;
    const me = this.hooks.localPlayer?.() ?? { id: "", name: "Du" };
    if (!snap) {
      this.brawlUi.setRemoteInvite(null);
      if (this.brawlMatch && this.brawlNetMode) {
        this.exitBrawlMinigame(true);
      }
      return;
    }

    const mySide: BrawlSide | null =
      snap.fighters.A.playerId === me.id ? "A"
      : snap.fighters.B.playerId === me.id ? "B"
      : null;

    if (mySide) {
      this.brawlUi.setRemoteInvite(null);
      const match: BrawlMatchState = {
        ...snap,
        fighters: { A: { ...snap.fighters.A }, B: { ...snap.fighters.B } },
        lastEvent: snap.lastEvent ? { ...snap.lastEvent } : null,
        aiTimer: 0,
      };
      this.brawlLocalSide = mySide;
      this.brawlNetMode = true;
      const wasActive = this.brawlMatch !== null;
      this.brawlMatch = match;
      if (this.scene) {
        if (!wasActive) {
          this.scene.startBrawlFight(match, mySide);
          this.brawlUi.showFight();
          this.overlay.classList.add("brawl-fight-on");
          document.body.dataset.brawl = "1";
          this.hooks.sound("bell");
        } else {
          this.scene.setBrawlFightState(match, mySide);
        }
        this.playBrawlEventSfx(match);
        this.brawlUi.updateFight(match, mySide, 0.05);
      }
      return;
    }

    if (snap.phase !== "finished" && snap.fighters.B.playerId === null && snap.fighters.A.playerId) {
      this.brawlUi.setRemoteInvite(snap);
    } else {
      this.brawlUi.setRemoteInvite(null);
    }
  }

  private joinRemotePvPBrawl(snap: BrawlSnapshot): void {
    if (!this.city) return;
    if (!this.scene) this.open();
    if (!this.scene) return;
    this.startBrawlMinigame({
      brawlId: snap.brawlId,
      x: snap.x,
      z: snap.z,
      participants: 2,
      hasPoliceStation: false,
      policeOverloaded: false,
      policeDispatched: false,
      policeArrived: false,
      pvpJoinable: true,
      pvpHostName: snap.fighters.A.name,
    });
  }

  private showBrawlNotice(text: string): void {
    const el = this.overlay.querySelector<HTMLElement>(".pk-hint") ?? this.overlay.querySelector<HTMLElement>(".pk-info-text");
    if (el) el.textContent = text;
  }

  showGate(city: CityState, cell: number): void {
    this.city = city;
    this.gateCell = cell;
    this.gate.hidden = false;
    document.body.dataset.parkGate = "on";
    this.hooks.opened();
    this.renderGate();
  }

  hideGate(): void {
    if (this.gate.hidden) return;
    this.gate.hidden = true;
    document.body.dataset.parkGate = "off";
  }

  private renderGate(): void {
    const zoo = this.zoo();
    const animals = zoo?.animals.filter((animal) => animal.cell >= 0).length ?? 0;
    const lines = zoo
      ? [
        ["👥", "Besucher", `${zoo.visitors}`],
        ["😊", "Zufriedenheit", `${Math.round(zoo.satisfaction)} %`],
        ["💶", "Einnahmen", `${euro.format(Math.round(zoo.income * PER_DAY))} € / Tag`],
        ["🦒", "Gehege · Tiere", `${zoo.habitats.length} · ${animals}`],
      ]
      : [];
    setHtml(this.gate, `
      <div class="panel-head"><p class="eyebrow">Erlebnispark</p><button type="button" class="pk-x" data-act="close-gate" aria-label="Schließen">×</button></div>
      <p class="pk-gate-lead">${zoo?.habitats.length ? "Euer Zoo hinter dem Tor. Gehege, Wege und Stände baust du im Park." : "Noch leer: Betritt den Park und baue Gehege, Wege und einen Essensstand."}</p>
      ${(() => { const wl = this.city ? activeWildlife(this.city) : null; const ready = wl && this.city ? wl.animals.filter((a) => a.mood !== "captured" && a.mood !== "fleeing" && wildAnimalStatus(this.city!, a).capture.ok) : []; if (ready.length === 0) return ""; const names = ready.map((a) => speciesInfo(a.species)?.name ?? a.species).join(", "); return `<p class="pk-gate-hint">Wildtier-Sichtung in der Stadt-Wildnis: ${names} – per Zoo-Ranger einfangbar.</p>`; })()}
      ${this.gateCell >= 0 && this.city && this.city.services[this.gateCell] === ServiceKind.Tierpark && !isBigTierpark(this.city, this.gateCell) ? `<p class="pk-gate-hint">Alter Spielstand: Dein Erlebnispark steht noch auf einem Feld. Mach 3×3 Felder an der Straße frei und lade das Spiel neu, dann wächst er zum großen Park. Nichts wird abgerissen.</p>` : ""}
      <dl class="pk-gate-stats">${lines.map(([icon, label, value]) => `<div><dt>${icon} ${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      <button type="button" class="pk-enter" data-act="enter">Erlebnispark betreten</button>`);
  }

  // ------------------------------------------------------------ park level

  private showLoading(on: boolean): void {
    const sign = this.overlay.querySelector<HTMLElement>(".pk-loading")!;
    if (sign.hidden === on) sign.hidden = !on;
  }

  /** Paint the loading sign first: building the park keeps the page busy for a moment. */
  private openSoon(): void {
    if (this.scene || !this.city) return;
    this.hideGate();
    this.showLoading(true);
    this.overlay.hidden = false;
    let started = false;
    const start = (): void => {
      if (started) return;
      started = true;
      this.open();
    };
    requestAnimationFrame(() => window.setTimeout(start, 0));
    window.setTimeout(start, 200);
  }

  open(): void {
    if (this.scene || !this.city) return;
    this.showLoading(true);
    this.hideGate();
    this.overlay.hidden = false;
    document.body.dataset.park = "on";
    // Fresh canvas each time (a disposed renderer loses its context).
    const old = this.overlay.querySelector("#park-canvas") as HTMLCanvasElement;
    const canvas = old.cloneNode(false) as HTMLCanvasElement;
    old.replaceWith(canvas);
    const low = gfxProfile(loadGfxPreset(), window.devicePixelRatio || 1).level === "low";
    try {
      this.scene = new ParkScene(canvas, low);
      this.canvasSize?.stop();
      this.canvasSize = new CanvasSize(canvas);
      this.scene.coasters.onSplash = () => this.hooks.sound("splash");
    } catch (error) {
      // No WebGL context: stay in the city instead of an empty park without a way back.
      console.warn("Tierpark nicht verfügbar", error);
      this.overlay.hidden = true;
      document.body.dataset.park = "off";
      this.hooks.flash("Der Erlebnispark konnte gerade nicht starten. Versuch es gleich noch einmal.");
      return;
    }
    this.bindCanvas(canvas);
    this.tool = null;
    this.tab = "habitat";
    this.hooks.mode(true);
    this.resize();
    this.update(this.city);
    this.scene?.crowd.prewarm(40, this.want(this.zoo()?.visitors ?? 0));
    this.renderBuild();
    this.hooks.sound("toggle");
  }

  /** 0.184: Airplane flight hooks for flying over the Erlebnispark & parachuting in. */
  setPlaneActive(on: boolean): void {
    this.planeActive = on;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.scene?.canvas ?? null;
  }

  attachObject(obj: THREE.Object3D): void {
    this.scene?.scene.add(obj);
  }

  detachObject(obj: THREE.Object3D): void {
    this.scene?.scene.remove(obj);
  }

  setPlanePose(x: number, y: number, z: number, yaw: number, pitch: number, fovOverride?: number, roll = 0): void {
    this.scene?.setWalkPose(x, y, z, yaw, pitch, fovOverride, roll);
  }

  endPlanePose(): void {
    this.scene?.endWalk();
  }

  landWalkFromSky(x: number, z: number, yaw: number): boolean {
    const scene = this.scene;
    if (!scene || this.walk.active) return false;
    const grid = scene.walkGrid;
    const entrance = this.zoo()?.park?.entrance ?? parkIndex(PARK_SIZE >> 1, PARK_SIZE - 1);
    const at = parkStart(grid.grid, grid.posts, x, z) ?? parkStart(grid.grid, grid.posts, tileWorld(entrance).x, tileWorld(entrance).z);
    if (!at) return false;
    return this.commitWalkStart(at.x, at.z, yaw);
  }

  private leaveAskedAt = -9999;

  close(): void {
    if (!this.scene) return;
    this.leaveAskedAt = -9999;
    this.planeActive = false;
    this.toggleTopMenu(false);
    this.resumeWalk = null;
    this.clearWalkHold();
    this.walkMenu.hide();
    this.cancelWalkStart();
    this.exitBrawlMinigame(true);
    this.brawlUi.hideChoice();
    this.walk.exit();
    this.stopRide();
    this.ridePanel.hide();
    this.guestPanel.hide();
    for (const mark of this.peerMarks.values()) mark.el.remove();
    this.peerMarks.clear();
    this.scene.coasters.setPlayerRiders([]);
    this.scene.dispose();
    this.scene = null;
    this.overlay.hidden = true;
    this.fx.replaceChildren();
    this.coins = 0;
    this.drag = null;
    this.pan = null;
    this.pointers.clear();
    this.twoFinger.reset();
    this.toggleGoals(false);
    this.toggleStats(false);
    this.toggleBoard(false);
    this.toggleStaff(false);
    document.body.dataset.park = "off";
    this.hooks.closeHabitat();
    this.hooks.mode(false);
  }

  update(city: CityState): void {
    this.city = city;
    const zoo = this.zoo();
    if (!this.gate.hidden) {
      if (city.services[this.gateCell] !== 20) this.hideGate();
      else this.renderGate();
    }
    if (!this.scene) return;
    if (!zoo?.park || zoo.gate < 0) {
      this.close();
      return;
    }
    this.scene.sync(zoo, city.tick);
    if (this.pendingStation >= 0) {
      const made = zoo.coasters?.find((coaster) => coaster.station === this.pendingStation && (this.pendingBp || coaster.pieces.length === 0));
      if (made) {
        this.pendingStation = -1;
        const fromBp = this.pendingBp;
        this.pendingBp = false;
        this.setTool(null);
        this.ridePanel.showCoaster(city, made.id, !fromBp);
      }
    }
    if (this.pendingFlat >= 0) {
      const made = zoo.flats?.find((flat) => flat.tile === this.pendingFlat);
      if (made) {
        this.pendingFlat = -1;
        this.setTool(null);
        this.ridePanel.showFlat(city, made.id);
      }
    }
    this.ridePanel.update(city);
    this.pitbikePanel.refresh(city);
    if (this.pendingPitbikeStart >= 0) {
      const added = city.progress?.zoo?.pitbikes?.find((t) => t.start === this.pendingPitbikeStart);
      if (added) {
        this.pendingPitbikeStart = -1;
        this.setTool(null);
        this.pitbikePanel.show(city, added.id, !pitbikeLayout(added).closed);
      }
    }
    this.editorPreview();
    this.renderTop(zoo);
    if (this.statsOpen) this.renderStats(zoo);
    if (this.boardOpen) this.renderBoard(zoo);
    this.staffPanel.update(zoo, city.funds, city);
    if (zoo.staffNote && zoo.staffNote.tick !== this.staffNoteTick && zoo.staffNote.tick <= city.tick) {
      this.staffNoteTick = zoo.staffNote.tick;
      this.notice(zoo.staffNote.text);
    }
    this.renderStars(zoo);
    this.renderHint();
    const staffKey = `${this.tab}:${zoo.janitors ?? 0}:${zoo.mechanics?.length ?? 0}:${zoo.acts?.length ?? 0}:${JSON.stringify(city.progress?.tourism ?? null)}`;
    if (staffKey !== this.staffKey) {
      this.staffKey = staffKey;
      if (this.tab === "staff") this.renderBuild();
    }
  }

  private canvasSize: CanvasSize | null = null;

  private canvasEl(): HTMLCanvasElement | null {
    return this.overlay.querySelector<HTMLCanvasElement>("#park-canvas");
  }

  resize(): void {
    if (!this.scene) return;
    const canvas = this.canvasEl();
    this.scene.resize(canvas?.clientWidth || window.innerWidth, canvas?.clientHeight || window.innerHeight);
    this.updateInset();
  }

  private updateInset(): void {
    if (!this.scene) return;
    const top = (this.overlay.querySelector(".pk-top") as HTMLElement).getBoundingClientRect();
    const bar = this.build.getBoundingClientRect();
    const compact = window.innerWidth <= 1100 || window.innerHeight <= 520;
    if (this.scene.ridingId >= 0 || this.scene.isWalking || this.scene.isBrawlFighting()) return;
    const zooPanel = document.body.dataset.zoo === "on" ? document.querySelector<HTMLElement>("#zoo-panel") : null;
    const staffOpen = this.staffPanel.open;
    const panel = zooPanel && !zooPanel.hidden ? zooPanel.getBoundingClientRect() : this.ridePanel.open ? this.ridePanel.el.getBoundingClientRect() : this.pitbikePanel.open ? this.pitbikePanel.el.getBoundingClientRect() : staffOpen && !compact ? this.staffPanel.el.getBoundingClientRect() : null;
    let side = (this.statsOpen || this.boardOpen || this.goalsOpen || staffOpen) && !compact ? (this.goalsOpen ? this.goals : this.boardOpen ? this.board : staffOpen ? this.staffPanel.el : this.stats).getBoundingClientRect().width + 12 : 0;
    let bottom = bar.height > 0 ? Math.max(0, window.innerHeight - bar.top) : 0;
    // The track editor is a tray at the bottom on every screen; on phones all panels are bottom sheets.
    const sheet = compact || (this.ridePanel.open && this.ridePanel.editing);
    // A narrow habitat panel in a wide window stands beside the habitat, not below it.
    const beside = panel && zooPanel && !zooPanel.hidden && panel.width < window.innerWidth * 0.55;
    if (panel && (!sheet || beside)) side = Math.max(side, window.innerWidth - panel.left);
    if (panel && sheet && !beside) bottom = Math.max(0, window.innerHeight - panel.top);
    if (staffOpen && compact) bottom = Math.max(bottom, window.innerHeight - this.staffPanel.el.getBoundingClientRect().top);
    this.scene.setInset(side, bottom, top.bottom);
    // "Rückgängig" sits right above the build bar
    document.body.style.setProperty("--park-undo", `${Math.round(bottom) + 12}px`);
    this.placeStaffPanel();
    this.placeSidePanel(this.board, this.boardOpen);
    if (!compact) this.placeSidePanel(this.pitbikePanel.el, this.pitbikePanel.open);
    if (!sheet) this.placeSidePanel(this.ridePanel.el, this.ridePanel.open);
    {
      for (const panelEl of [...(sheet ? [this.ridePanel.el] : []), ...(compact ? [this.pitbikePanel.el] : [])]) {
        panelEl.style.top = "";
        panelEl.style.height = "";
        panelEl.style.maxHeight = "";
        panelEl.style.bottom = "";
      }
    }
  }

  /** Desktop: keep the staff window fully above the hint and the build bar. */
  private placeStaffPanel(): void {
    this.placeSidePanel(this.staffPanel.el, this.staffPanel.open);
  }

  /** Desktop: keep a park side window fully above the hint and the build bar. Short landscape: Feedback-Tafel sits fully below the header. */
  private placeSidePanel(el: HTMLElement, open: boolean): void {
    const compact = window.innerWidth <= 1100 || window.innerHeight <= 520;
    const short = window.innerHeight <= 520;
    if (!open) {
      el.style.top = "";
      el.style.height = "";
      el.style.maxHeight = "";
      el.style.bottom = "";
      return;
    }
    if (compact) {
      if (el === this.board && short) {
        const head = (this.overlay.querySelector(".pk-top") as HTMLElement).getBoundingClientRect();
        const gap = 6;
        const ceiling = head.bottom + gap;
        el.style.top = `${Math.max(8, ceiling)}px`;
        el.style.bottom = `${gap}px`;
        el.style.height = "";
        el.style.maxHeight = "none";
        return;
      }
      el.style.top = "";
      el.style.height = "";
      el.style.maxHeight = "";
      el.style.bottom = "";
      return;
    }
    el.style.bottom = "";
    const head = (this.overlay.querySelector(".pk-top") as HTMLElement).getBoundingClientRect();
    const bar = this.build.getBoundingClientRect();
    const hint = this.hint.getBoundingClientRect();
    const gap = 10;
    const ceiling = head.bottom + gap;
    const floor = (hint.height > 4 ? Math.min(hint.top, bar.top) : bar.top) - gap;
    const height = Math.max(220, floor - ceiling);
    el.style.top = `${Math.max(8, ceiling)}px`;
    el.style.height = `${height}px`;
    el.style.maxHeight = `${height}px`;
  }

  /** Visual crowd size: the park's visitor count, capped for the screen. */
  private want(visitors: number): number {
    return Math.min(visitors, window.innerWidth < 700 ? 60 : 120);
  }

  /** 0.137: `simDt` is game time (speed-scaled, 0 when paused); camera/UI use real `dt`. */
  frame(dt: number, simDt = dt): void {
    const scene = this.scene;
    if (!scene) return;
    const zoo = this.zoo();
    this.walk.update(dt);
    if (this.walk.active) {
      this.walk.hud.classList.toggle("hush", this.ridePanel.open || this.pitbikePanel.open || this.boardOpen || document.querySelector("#zoo-panel:not([hidden])") !== null);
      if (this.tool && !this.pending) {
        const cv = this.overlay.querySelector<HTMLCanvasElement>("#park-canvas");
        if (cv) {
          const rect = cv.getBoundingClientRect();
          const hit = scene.pick(rect.left + rect.width * 0.5, rect.top + rect.height * 0.53);
          if (hit.tile >= 0 && hit.tile !== this.hover) {
            this.hover = hit.tile;
            this.preview();
          }
        }
      }
    }
    const speed = 40 * dt;
    if (!this.brawlMatch) {
      const arrows = !this.ridePanel.editing;
      if (this.keys.has("KeyW") || (arrows && this.keys.has("ArrowUp"))) scene.pan(0, speed * 8);
      if (this.keys.has("KeyS") || (arrows && this.keys.has("ArrowDown"))) scene.pan(0, -speed * 8);
      if (this.keys.has("KeyA") || (arrows && this.keys.has("ArrowLeft"))) scene.pan(speed * 8, 0);
      if (this.keys.has("KeyD") || (arrows && this.keys.has("ArrowRight"))) scene.pan(-speed * 8, 0);
    } else {
      this.stepActiveBrawl(dt);
    }
    scene.externalCamera = this.pitbikeRide.active;
    if (this.pitbikeRide.active) {
      this.pitbikeRide.update(dt);
    }
    if (this.canvasSize?.take()) this.resize();
    const events = scene.frame(dt, this.want(zoo?.visitors ?? 0), simDt);
    if (scene.drawn) this.showLoading(false);
    for (const event of events) this.onCrowd(event);
    // 0.137: coaster sounds (chain lift, rolling, wind, brakes, very quiet cheer); silent while paused.
    const ride = scene.rideSound();
    updateRideAudio(ride ? { ...ride, speed: dt > 0 ? simDt / dt : 1 } : null);
    this.updateGuest(scene, zoo);
    if (scene.ridingId >= 0) {
      const speed = this.rideHud.querySelector("#rh-speed") as HTMLElement;
      const text = `${scene.speedKmh} km/h`;
      if (speed.textContent !== text) speed.textContent = text;
      const g = scene.feel.floating > 0.25 ? "Schwerelos!" : `${scene.feel.g.toFixed(1).replace(".", ",").replace("-", "−")} G`;
      const force = this.rideHud.querySelector("#rh-g") as HTMLElement;
      if (force.textContent !== g) force.textContent = g;
      force.classList.toggle("stark", scene.feel.g > 2.6 || scene.feel.floating > 0.25);
      const seat = scene.coasters.riderAt(scene.ridingId);
      if (seat) this.ridePhoto.step(scene, seat, this.rideHud.querySelector("#rh-name")?.textContent ?? "");
      if (seat) this.hands.update(dt, seat.s, scene.rideCamIndex === 0);
      this.syncPlayerRiders();
    } else if (this.peers.some((peer) => peer.rideId >= 0)) {
      this.syncPlayerRiders();
    }
    this.placeDim();
    this.placePing();
    this.placePeerMarks();
    this.syncCamButtons();
    this.hooks.frame();
  }

  /** 0.137 Dev-Menü: live numbers for the stats overlay. */
  devStats(): Record<string, string | number> {
    const scene = this.scene;
    if (!scene) return {};
    const s = scene.stats();
    return {
      "Draw Calls": s.drawCalls,
      Dreiecke: s.triangles,
      Besucher: s.walkers,
      Tiere: this.zoo()?.animals.length ?? 0,
      Bahnen: s.coasters.moving,
    };
  }

  devCamera(): string {
    return this.scene?.devCamera() ?? "–";
  }

  devResetCamera(): void {
    this.scene?.devResetCamera();
  }

  /** The guest window follows the live visitor; "Folgen" keeps the camera on them. */
  private updateGuest(scene: ParkScene, zoo: ZooState | null): void {
    if (!this.guestPanel.open) return;
    const id = this.guestPanel.guest;
    const walker = scene.guestById(id);
    const ctx: GuestContext = {
      now: scene.crowd.time,
      rideName: (rideId) => {
        const coaster = zoo?.coasters?.find((entry) => entry.id === rideId);
        if (coaster) return coaster.name;
        const flat = zoo?.flats?.find((entry) => entry.id === rideId);
        return flat ? flat.name : undefined;
      },
    };
    const brawlInfo = walker ? scene.brawlForGuest(walker.id) : null;
    const cap = this.city ? policeCapacity(this.city) : { stations: 0, totalUnits: 0 };
    const pStat = this.hooks.policeStatus?.();
    const usedUnits = (pStat?.activeAccidents ?? 0) + (pStat?.activeParkCalls ?? 0);
    const brawlState = brawlInfo
      ? {
          brawlId: brawlInfo.id,
          participants: brawlInfo.participantIds.length,
          hasPoliceStation: cap.stations > 0,
          policeOverloaded: cap.stations > 0 && usedUnits >= cap.totalUnits && !brawlInfo.policeDispatched,
          policeDispatched: brawlInfo.policeDispatched,
          policeArrived: brawlInfo.policeArrived,
        }
      : null;
    this.guestPanel.update(walker, ctx, performance.now(), brawlState);
    this.hooks.onParkPoliceCalls?.(scene.activeParkPoliceCalls());
    if (!walker) {
      scene.selectGuest(-1);
      return;
    }
    // 0.143: Ich-Sicht folgt dem Besucher auch in die Achterbahn — Sitzkamera im Zug, nach dem Aussteigen zurück.
    const egoOn = this.guestPanel.follows && this.guestPanel.ego && !this.walk.active;
    if (egoOn && walker.state === "ride" && walker.ride !== undefined && scene.coasters.running(walker.ride)) {
      if (scene.ridingId !== walker.ride && (scene.ridingId < 0 || this.egoRide)) {
        if (this.egoRide) scene.stopRide();
        this.egoRide = scene.startRide(walker.ride, walker.id % 4);
      }
      if (this.egoRide) return;
    }
    if (this.egoRide) {
      this.egoRide = false;
      if (scene.ridingId >= 0) scene.stopRide();
      // Back on the path: the next frames ease the eye pose from the exit.
      this.egoPose = null;
    }
    if (this.guestPanel.follows && !this.walk.active && scene.ridingId < 0) {
      if (this.guestPanel.ego) {
        // 0.203: Live 3D seat pose for flat rides (carousel, wheel, tower, bumper) & pitbike tracks in First-Person!
        const ridePose = walker.state === "ride" ? scene.guestRidePose(id) : null;
        if (ridePose) {
          this.egoPose = { x: ridePose.x, y: ridePose.y, z: ridePose.z, yaw: ridePose.yaw, pitch: ridePose.pitch };
          scene.setEgoGuest(walker.id);
          scene.setWalkPose(ridePose.x, ridePose.y, ridePose.z, ridePose.yaw, ridePose.pitch);
        } else {
          const at = scene.guestWorld(id);
          if (at) this.guestEgo(scene, walker, at);
          else if (this.egoPose) scene.setWalkPose(this.egoPose.x, this.egoPose.y, this.egoPose.z, this.egoPose.yaw, this.egoPose.pitch);
        }
      } else {
        if (this.egoPose) this.endGuestEgo();
        const at = scene.guestWorld(id);
        if (at) scene.lookAt(at.x, at.z);
      }
    }
  }

  /** 0.143: the first-person follow view is riding along in the followed visitor's coaster seat. */
  private egoRide = false;

  /** Last eye pose of the first-person follow view (null while it is off). */
  private egoPose: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;

  private guestEgo(scene: ParkScene, walker: Walker, at: { x: number; z: number }): void {
    const heading = scene.walkerWorld(walker).heading;
    // Walk camera yaw 0 looks along −z; visitors face +z at heading 0.
    const want = heading + Math.PI;
    const prev = this.egoPose;
    let yaw = want;
    if (prev) {
      let diff = (want - prev.yaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      else if (diff < -Math.PI) diff += Math.PI * 2;
      yaw = prev.yaw + diff * 0.12;
    }
    const sit = walker.state === "sit";
    const y = (sit ? 1.0 : 1.45) + (walker.state === "walk" ? Math.abs(Math.sin(performance.now() / 1000 * Math.PI * 5.5 + walker.id)) * 0.04 : 0);
    this.egoPose = { x: at.x, y, z: at.z, yaw, pitch: -0.05 };
    scene.setEgoGuest(walker.id);
    scene.setWalkPose(at.x, y, at.z, yaw, -0.05);
  }

  /** Back to the normal park camera after the first-person follow view (the follow target stays in focus). */
  private endGuestEgo(): void {
    if (!this.egoPose) return;
    const last = this.egoPose;
    this.egoPose = null;
    const scene = this.scene;
    if (!scene) return;
    scene.setEgoGuest(-1);
    if (!this.walk.active) {
      scene.endWalk();
      scene.lookAt(last.x, last.z);
    }
  }

  // ------------------------------------------------------------ habitat build mode

  /** Hole in the dim layer around the habitat in build mode (convex hull of its box on screen). */
  private placeDim(): void {
    const build = this.hooks.build();
    const scene = this.scene;
    this.dim.hidden = !build || !scene;
    if (!build || !scene) return;
    const at = habitatWorld(build.cell);
    const r = (HABITAT_TILES * 2) / 2 + 0.1;
    const points: { x: number; y: number }[] = [];
    for (const y of [0, 0.9]) for (const [dx, dz] of [[-r, -r], [r, -r], [r, r], [-r, r]]) {
      const p = scene.project(at.x + dx, y, at.z + dz);
      if (p.behind) {
        this.dim.hidden = true;
        return;
      }
      points.push({ x: p.x, y: p.y });
    }
    const hull = convexHull(points);
    const w = this.dim.clientWidth || window.innerWidth;
    const h = this.dim.clientHeight || window.innerHeight;
    const path = hull.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(", ");
    this.dim.style.clipPath = `polygon(evenodd, 0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, 0 0, ${path}, ${hull[0].x.toFixed(1)}px ${hull[0].y.toFixed(1)}px, 0 0)`;
  }

  /** Furniture preview (green fits / red blocked) or the removal marker at the hovered spot. */
  private buildPreview(): void {
    const scene = this.scene;
    if (!scene) return;
    const build = this.hooks.build();
    const zoo = this.zoo();
    const habitat = build && zoo ? habitatAt(zoo, build.cell) : null;
    if (!build || !habitat || !this.spot || !build.tool) {
      if (build) {
        scene.setItemGhost(build.cell, null);
        scene.setSpotMark(build.cell, null);
      }
      return;
    }
    const { x, y } = this.spot;
    if (build.tool === "remove") {
      scene.setItemGhost(build.cell, null);
      const item = itemAt(habitat, x, y);
      scene.setSpotMark(build.cell, item ? { x: item.x, y: item.y, size: itemSize(item.kind) } : { x, y, size: 1, color: 0xfff6d8 });
      return;
    }
    const size = itemSize(build.tool);
    // Bigger items: the cursor spot is their top-left; clamp so they stay inside.
    const gx = Math.min(x, 8 - size);
    const gy = Math.min(y, 8 - size);
    const ok = itemFits(habitat, build.tool, gx, gy) && habitat.items.length < MAX_ITEMS && (this.city?.funds ?? 0) >= ITEM_INFO[build.tool].cost;
    scene.setSpotMark(build.cell, null);
    scene.setItemGhost(build.cell, { kind: build.tool, x: gx, y: gy, size, rot: build.rot, ok });
  }

  private buildClick(clientX: number, clientY: number): boolean {
    const build = this.hooks.build();
    const scene = this.scene;
    if (!build || !scene) return false;
    const spot = scene.pickSpot(build.cell, clientX, clientY);
    if (!spot) return false;
    if (build.tool && build.tool !== "remove") {
      const size = itemSize(build.tool);
      spot.x = Math.min(spot.x, 8 - size);
      spot.y = Math.min(spot.y, 8 - size);
      const zoo = this.zoo();
      const habitat = zoo ? habitatAt(zoo, build.cell) : null;
      if (habitat && !itemFits(habitat, build.tool, spot.x, spot.y)) {
        this.notice("Hier steht schon etwas.");
        this.hooks.sound("reject");
        return true;
      }
    }
    this.hooks.buildAt(spot.x, spot.y);
    this.spot = spot;
    this.buildPreview();
    return true;
  }

  // ------------------------------------------------------------ crowd effects

  private onCrowd(event: CrowdEvent): void {
    const scene = this.scene!;
    this.ridePanel.onCrowd(event);
    if (event.type === "buy" && event.refused) {
      this.counters.refused += 1;
      return;
    }
    if (event.type === "gate") {
      this.counters.refused += 1;
      return;
    }
    if (event.type === "ride") {
      this.counters.rides += 1;
      if (event.mood === "pricey") this.counters.refused += 1;
      if (event.price > 0) this.coin(event.tile, event.price);
      if (event.photo) this.coin(event.tile, event.photo, "Foto ");
      return;
    }
    if (event.type === "buy") {
      this.counters.buys += 1;
      this.counters.money += event.price;
      if (this.coins >= 14) return;
      const at = tileWorld(event.tile);
      const p = scene.project(at.x, 2.6, at.z);
      if (p.behind || p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight) return;
      const coin = document.createElement("span");
      coin.className = "pk-coin";
      coin.textContent = `+${event.price} €`;
      coin.style.left = `${p.x.toFixed(0)}px`;
      coin.style.top = `${p.y.toFixed(0)}px`;
      this.fx.append(coin);
      this.coins += 1;
      this.counters.coins += 1;
      window.setTimeout(() => {
        coin.remove();
        this.coins -= 1;
      }, 1500);
    } else if (event.type === "look") {
      this.counters.looks += 1;
      // 0.135: no floating thought bubbles over visitors; thoughts live in the guest window ("Gedanken").
    } else if (event.type === "sit") {
      this.counters.sits += 1;
    }
  }

  private coin(tile: number, price: number, label = ""): void {
    const scene = this.scene!;
    this.counters.money += price;
    if (this.coins >= 14) return;
    const at = tileWorld(tile);
    const p = scene.project(at.x, 2.6, at.z);
    if (p.behind || p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight) return;
    const coin = document.createElement("span");
    coin.className = "pk-coin";
    coin.textContent = `${label}+${price} €`;
    coin.style.left = `${p.x.toFixed(0)}px`;
    coin.style.top = `${p.y.toFixed(0)}px`;
    this.fx.append(coin);
    this.coins += 1;
    this.counters.coins += 1;
    window.setTimeout(() => {
      coin.remove();
      this.coins -= 1;
    }, 1500);
  }

  // ------------------------------------------------------------ input

  private camModes(): { pan: boolean; orbit: boolean } {
    return {
      pan: document.body.dataset.pan === "on",
      orbit: document.body.dataset.orbit === "on",
    };
  }

  /** Park top bar menu (camera modes, Statistik, Wertung, Zu Fuß, Feedback, park name). */
  private toggleTopMenu(open?: boolean): void {
    const menu = this.overlay.querySelector<HTMLElement>("#pk-menu");
    const btn = this.overlay.querySelector<HTMLButtonElement>('[data-act="topmenu"]');
    if (!menu || !btn) return;
    const next = open ?? menu.hidden;
    menu.hidden = !next;
    btn.setAttribute("aria-expanded", String(next));
    btn.classList.toggle("active", next);
  }

  private syncCamButtons(): void {
    const { pan, orbit } = this.camModes();
    const panBtn = this.overlay.querySelector<HTMLButtonElement>('[data-act="pan"]');
    const orbitBtn = this.overlay.querySelector<HTMLButtonElement>('[data-act="orbit"]');
    if (panBtn) {
      panBtn.classList.toggle("active", pan);
      panBtn.setAttribute("aria-pressed", String(pan));
    }
    if (orbitBtn) {
      orbitBtn.classList.toggle("active", orbit);
      orbitBtn.setAttribute("aria-pressed", String(orbit));
    }
    this.overlay.dataset.cam = orbit ? "orbit" : pan ? "pan" : "off";
  }

  private pinchPoints(): TouchPoint[] {
    const out = this.touchPoints;
    out.length = 0;
    for (const [id, p] of this.pointers) out.push({ id, x: p.x, y: p.y });
    return out;
  }

  private lookAt: { id: number; x: number; y: number } | null = null;

  private bindCanvas(canvas: HTMLCanvasElement): void {
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      canvas.addEventListener(type, (event) => {
        if (this.lookAt?.id !== event.pointerId) return;
        this.lookAt = null;
        this.scene?.feel.hold(false);
      });
    }
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      if (this.scene && this.scene.ridingId >= 0) {
        // Riding: dragging turns the head
        this.lookAt = { id: event.pointerId, x: event.clientX, y: event.clientY };
        this.scene.feel.hold(true);
        return;
      }
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 2) {
        // Two fingers: pinch zoom + orbit/tilt, cancel any build drag (same idea as the city).
        this.clearWalkHold();
        if (this.longMove) this.longMoveEnd(true);
        this.drag = null;
        this.pan = null;
        this.scene?.setGhost([], null);
        // New baseline from the current finger pose.
        this.twoFinger.reset();
        this.twoFinger.update(this.pinchPoints());
        // A running camera flight would fight the fingers.
        this.scene?.pan(0, 0);
        return;
      }
      const { pan: panMode, orbit: orbitMode } = this.camModes();
      const touch = event.pointerType !== "mouse";
      // Match the city: Orbit / middle-pan / right-orbit take priority over build strokes.
      if (orbitMode && event.button === 0) {
        this.pan = { x: event.clientX, y: event.clientY, moved: false, orbit: true, touch, armed: !touch, holdX: 0, holdY: 0 };
        this.armWalkHold(event);
        return;
      }
      if ((panMode && event.button === 0) || event.button === 1) {
        this.pan = { x: event.clientX, y: event.clientY, moved: false, orbit: false, touch, armed: !touch, holdX: 0, holdY: 0 };
        if (event.button === 0) this.armWalkHold(event);
        return;
      }
      if (event.button === 2) {
        this.pan = { x: event.clientX, y: event.clientY, moved: false, orbit: true, touch, armed: !touch, holdX: 0, holdY: 0 };
        return;
      }
      const buildDrag = event.button === 0 && this.tool && this.tool !== "entrance" && this.tool !== "coaster" && this.tool !== "rafting" && this.tool !== "pitbike" && !isFlat(this.tool) && !isAct(this.tool) && !bpOf(this.tool) && !pbBpOf(this.tool) && !isHabitat(this.tool);
      if (buildDrag) {
        const tile = this.scene!.pick(event.clientX, event.clientY).tile;
        if (tile >= 0) this.drag = { start: tile, tile };
        this.preview();
        return;
      }
      // Default left drag pans the park (same as city inspect drag-to-pan).
      this.pan = { x: event.clientX, y: event.clientY, moved: false, orbit: false, touch, armed: !touch, holdX: 0, holdY: 0 };
      this.armWalkHold(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      const scene = this.scene;
      if (!scene) return;
      if (this.lookAt?.id === event.pointerId) {
        scene.feel.look((event.clientX - this.lookAt.x) * 0.0055, (event.clientY - this.lookAt.y) * 0.0045);
        this.lookAt.x = event.clientX;
        this.lookAt.y = event.clientY;
        return;
      }
      const prev = this.pointers.get(event.pointerId);
      if (prev) this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.twoFinger.active && this.pointers.size >= 2) {
        this.clearWalkHold();
        const cam = this.twoFinger.update(this.pinchPoints());
        if (cam.zoom !== 1) scene.zoom(cam.zoom);
        if (cam.dAzimuth !== 0 || cam.dPolar !== 0) scene.orbit(cam.dAzimuth, cam.dPolar);
        if (Math.abs(cam.panX) > 0.01) scene.pan(cam.panX, 0);
        return;
      }
      if (this.walkHoldId === event.pointerId) {
        const dx = event.clientX - this.walkHoldX;
        const dy = event.clientY - this.walkHoldY;
        if (Math.hypot(dx, dy) >= MAP_LONG_PRESS_SLOP) this.clearWalkHold();
      }
      if (this.longMove) {
        if (this.longMove.id === event.pointerId) this.longMoveTo(event.clientX, event.clientY);
        return;
      }
      if (this.pan && prev) {
        const dx = event.clientX - prev.x;
        const dy = event.clientY - prev.y;
        if (!this.pan.armed) {
          this.pan.holdX += dx;
          this.pan.holdY += dy;
          if (Math.hypot(this.pan.holdX, this.pan.holdY) < 8) return;
          this.clearWalkHold();
          this.pan.armed = true;
          this.pan.moved = true;
          return;
        }
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) this.pan.moved = true;
        if (this.pan.moved) {
          if (this.pan.orbit) {
            if (this.pan.touch) {
              const span = Math.max(280, Math.min(window.innerWidth, window.innerHeight));
              scene.orbit(-(dx / span) * 2.15, -(dy / span) * 1.3);
            } else {
              scene.orbit(-dx * 0.005, -dy * 0.003);
            }
          } else scene.pan(dx, dy);
        }
        return;
      }
      const build = this.hooks.build();
      if (build) {
        this.spot = scene.pickSpot(build.cell, event.clientX, event.clientY);
        this.buildPreview();
        return;
      }
      const tile = scene.pick(event.clientX, event.clientY, this.tool || this.moving ? "ground" : "inspect").tile;
      if (this.drag) {
        if (tile >= 0) this.drag.tile = tile;
      } else if (!this.pending) this.hover = tile;
      this.preview();
    });
    const end = (event: PointerEvent) => {
      const had = this.pointers.has(event.pointerId);
      this.pointers.delete(event.pointerId);
      if (this.walkHoldId === event.pointerId) this.clearWalkHold();
      if (this.longMove && this.longMove.id === event.pointerId) {
        this.walkMenuArmed = false;
        this.pan = null;
        this.longMoveEnd(event.type !== "pointerup");
        return;
      }
      if (this.twoFinger.active) {
        if (this.pointers.size < 2) this.twoFinger.reset();
        this.walkMenuArmed = false;
        return;
      }
      if (!had) return;
      if (this.drag) {
        const drag = this.drag;
        this.drag = null;
        if (event.type === "pointerup") {
          if (this.placeable()) this.setPending(drag.start, drag.tile);
          else if (drag.start !== drag.tile || !this.clearLantern(event.clientX, event.clientY, event.pointerType === "mouse" ? 14 : 24)) this.commitDrag(drag.start, drag.tile);
        }
        this.preview();
        return;
      }
      const pan = this.pan;
      this.pan = null;
      if (this.walkMenuArmed) {
        this.walkMenuArmed = false;
        return;
      }
      if (pan && !pan.moved && event.type === "pointerup") {
        if (event.button === 2) {
          if (this.pending || this.moving) {
            this.cancelPending();
            this.hooks.sound("click");
          } else if (this.tool || this.movePick) {
            this.movePick = false;
            this.setTool(null);
            this.hooks.sound("click");
          }
          return;
        }
        if (event.button !== 1) this.click(event.clientX, event.clientY);
      }
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", () => {
      if (this.drag || this.pointers.size || this.pending) return;
      this.hover = -1;
      this.spot = null;
      this.buildPreview();
      this.preview();
    });
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.scene?.zoom(Math.exp(event.deltaY * 0.0012));
    }, { passive: false });
  }

  private click(clientX: number, clientY: number): void {
    const scene = this.scene!;
    const zoo = this.zoo();
    if (!zoo?.park) return;
    if (this.walkStart.open) {
      this.tryWalkStart(scene.pick(clientX, clientY).tile);
      return;
    }
    if (this.hooks.build() && this.buildClick(clientX, clientY)) return;
    const tile = scene.pick(clientX, clientY, this.tool || this.moving ? "ground" : "inspect").tile;
    if (this.movePick && !this.moving) {
      this.movePick = false;
      this.renderBuild();
      if (tile >= 0) this.startMove(tile);
      if (!this.moving) this.notice("Hier steht nichts, das sich verschieben lässt (Wege, Bahnen und Gehege bleiben stehen).");
      return;
    }
    if (tile >= 0 && (this.moving || (this.tool && (isFlat(this.tool) || isHabitat(this.tool))))) {
      this.setPending(tile, tile);
      return;
    }
    if (this.tool === "rotate") {
      if (tile >= 0) this.turnExisting(tile);
      return;
    }
    if (this.tool === "coaster" || this.tool === "rafting") {
      if (tile < 0) return;
      const dir = this.stationFit(tile);
      this.pendingStation = tile;
      this.hooks.command({ op: "cstation", tile, dir: dir.dir, ...(this.tool === "rafting" ? { kind: "rafting" as const } : {}) });
      this.hooks.sound("place");
      return;
    }
    const findPitbikeHit = (cx: number, cy: number, t: number) => {
      const tracks = zoo.pitbikes;
      if (!tracks || tracks.length === 0) return undefined;
      const hitId = scene.pickPitbike(cx, cy);
      if (hitId > 0) {
        const byMesh = tracks.find((tr) => tr.id === hitId);
        if (byMesh) return byMesh;
      }
      if (t >= 0) {
        const direct = pitbikeAtTile(tracks, t);
        if (direct) return direct;
        // Touch-friendly 1-tile neighborhood fallback around the tapped tile (covers angled taps on the tall start arch)
        const tx = t % PARK_SIZE;
        const ty = Math.floor(t / PARK_SIZE);
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
          const nx = tx + dx;
          const ny = ty + dy;
          if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
          const near = pitbikeAtTile(tracks, ny * PARK_SIZE + nx);
          if (near) return near;
        }
      }
      return undefined;
    };
    if (this.tool === "pitbike" || pbBpOf(this.tool)) {
      const existing = findPitbikeHit(clientX, clientY, tile);
      if (existing) {
        this.setTool(null);
        this.ridePanel.hide();
        this.hooks.sound("click");
        this.pitbikePanel.show(this.city!, existing.id, !pitbikeLayout(existing).closed);
        return;
      }
    }
    if (this.tool === "pitbike") {
      if (tile < 0) return;
      const dir = this.buildRot ?? 0;
      const grid = occupancy(zoo.park, zoo.habitats, parkRides(zoo));
      const problem = pitbikeStartProblem(grid, tile, dir);
      if (problem) {
        this.hooks.sound("reject");
        this.notice(problem);
        return;
      }
      if ((this.city?.funds ?? 0) < PITBIKE_START_COST) {
        this.hooks.sound("reject");
        this.notice("Zu wenig Geld für den Pitbike-Start.");
        return;
      }
      scene.pitbikes.setGhost([], false);
      this.pendingPitbikeStart = tile;
      this.hooks.command({ op: "pbstart", tile, dir });
      this.hooks.sound("place");
      return;
    }
    const pbBp = pbBpOf(this.tool);
    if (pbBp) {
      if (tile < 0) return;
      const dir = this.buildRot ?? 0;
      const grid = occupancy(zoo.park, zoo.habitats, parkRides(zoo));
      const problem = pitbikeBlueprintProblem(grid, pbBp, tile, dir);
      if (problem) {
        this.hooks.sound("reject");
        this.notice(problem);
        return;
      }
      const cost = pitbikeBlueprintCost(pbBp);
      if ((this.city?.funds ?? 0) < cost) {
        this.hooks.sound("reject");
        this.notice("Zu wenig Geld für diese Pitbike-Strecke.");
        return;
      }
      scene.pitbikes.setGhost([], false);
      this.pendingPitbikeStart = tile;
      this.hooks.command({ op: "pbblueprint", bp: pbBp.id, tile, dir });
      this.hooks.sound("place");
      return;
    }
    const bp = bpOf(this.tool);
    if (bp) {
      if (tile < 0) return;
      const fit = this.blueprintFit(bp, tile);
      this.pendingStation = tile;
      this.pendingBp = true;
      this.hooks.command({ op: "cblueprint", bp: bp.id, tile, dir: fit.dir });
      this.hooks.sound("place");
      return;
    }
    const placeKind = flatKindOf(this.tool);
    if (placeKind) {
      if (tile < 0) return;
      const anchor = this.flatAnchor(tile);
      this.pendingFlat = anchor;
      this.hooks.command({ op: "fplace", kind: placeKind, tile: anchor, ...(this.buildRot !== null && this.buildRot > 0 ? { rot: this.buildRot } : {}) });
      this.hooks.sound("place");
      return;
    }
    if (isHabitat(this.tool)) {
      if (tile < 0) return;
      this.hooks.command({ op: "pbuild", kind: this.tool, cells: [this.anchorFor(tile)] });
      this.hooks.sound("place");
      return;
    }
    if (isAct(this.tool)) {
      if (tile < 0) return;
      this.hooks.command({ op: "act", tile, kind: this.tool.slice(4) as ActKind });
      this.hooks.sound("place");
      this.hireFx(this.tool, tile);
      return;
    }
    if (this.tool === "entrance") {
      if (tile < 0) return;
      this.hooks.command({ op: "pbuild", kind: "entrance", cells: [tile] });
      this.hooks.sound("place");
      return;
    }
    // The notice board beside the gate opens the Feedback-Tafel.
    if (!this.tool && !this.hooks.build() && !this.ridePanel.editing && scene.pickBoard(clientX, clientY)) {
      this.hooks.sound("click");
      this.toggleBoard(true);
      return;
    }
    // Select: animals open their card, habitats their panel, stands tell what they earn.
    if (!this.hooks.build()) {
      const brawlHit = scene.pickBrawl(clientX, clientY);
      if (brawlHit && brawlHit.participantIds.length > 0) {
        this.ridePanel.hide();
        this.hooks.closeHabitat();
        this.guestPanel.hide();
        this.openBrawlChoice(brawlHit);
        this.hooks.sound("click");
        return;
      }
      const guest = scene.pickWalker(clientX, clientY);
      if (guest >= 0) {
        this.ridePanel.hide();
        this.hooks.closeHabitat();
        scene.selectGuest(guest);
        this.guestPanel.show(guest);
        this.hooks.sound("click");
        return;
      }
      // On a stand or a coaster the building wins unless the animal is right under the pointer.
      const code = tile >= 0 ? occupancy(zoo.park, zoo.habitats, parkRides(zoo))[tile] : -1;
      const busy = code === TILE.coaster || STANDS.some((entry) => PARK_INFO[entry].code === code);
      const id = scene.pickAnimal(clientX, clientY, undefined, busy ? 10 : Infinity);
      if (id >= 0) {
        this.ridePanel.hide();
        this.hooks.sound("click");
        this.hooks.animal(id);
        return;
      }
    }
    if (tile < 0) return;
    // In the track editor a click on the ghost piece builds it; elsewhere it just keeps editing.
    if (this.ridePanel.editing) {
      const edited = zoo.coasters?.find((entry) => entry.id === this.ridePanel.coaster);
      if (edited) {
        const index = edited.pieces.length;
        const ghost = coasterLayout({ ...edited, pieces: [...edited.pieces, this.ridePanel.piece] });
        if (ghost.valid > index && ghost.tiles.some((entry) => entry.piece === index && entry.tile === tile)) this.ridePanel.placePiece();
      }
      return;
    }
    const coaster = coasterAtTile(zoo.coasters, tile);
    // 0.138: a stand or bench under high track wins over the track above it (the track can be tapped elsewhere).
    const below = tileAt(zoo.park, tile);
    if (coaster && (below === TILE.grass || walkable(below))) {
      this.hooks.sound("click");
      this.ridePanel.showCoaster(this.city!, coaster.id);
      return;
    }
    const pbTrack = findPitbikeHit(clientX, clientY, tile);
    if (pbTrack) {
      this.ridePanel.hide();
      this.hooks.sound("click");
      this.pitbikePanel.show(this.city!, pbTrack.id, !pitbikeLayout(pbTrack).closed);
      return;
    }
    const flat = flatAtTile(zoo.flats, tile);
    if (flat) {
      this.hooks.sound("click");
      this.ridePanel.showFlat(this.city!, flat.id);
      return;
    }
    const habitat = habitatAtTile(zoo.habitats, tile);
    if (habitat) {
      this.ridePanel.hide();
      this.hooks.sound("click");
      this.hooks.habitat(habitat.cell);
      return;
    }
    const code = occupancy(zoo.park, zoo.habitats, parkRides(zoo))[tile];
    if (code === TILE.entrance) {
      this.hooks.sound("click");
      this.ridePanel.showGate(this.city!);
      return;
    }
    const stand = STANDS.find((entry) => PARK_INFO[entry].code === code);
    if (stand) {
      this.hooks.sound("click");
      this.ridePanel.showStand(this.city!, tile);
      return;
    }
    this.ridePanel.hide();
    const kind = (Object.keys(PARK_INFO) as ParkObject[]).find((entry) => PARK_INFO[entry].code === code && entry !== "path");
    if (kind) {
      const info = PARK_INFO[kind];
      const reachable = summarize(zoo.park, zoo.habitats, parkRides(zoo)).spots[kind]?.some((spot) => spot.tile === tile) ?? kind === "entrance";
      this.notice(`${info.name}${info.price ? ` · ${info.price} € pro Kauf` : ""}${!reachable && kind !== "entrance" && kind !== "tree" && kind !== "flowers" ? " · Kein Weg daneben, Besucher kommen nicht hin." : ""}`);
    }
  }

  /** Demolition on a lantern takes only the lantern, the path below stays. */
  private clearLantern(clientX: number, clientY: number, reach: number): boolean {
    const tile = this.tool === "clear" ? this.scene?.pickLantern(clientX, clientY, reach) ?? -1 : -1;
    if (tile < 0) return false;
    this.takeLanterns([tile]);
    return true;
  }

  private takeLanterns(cells: number[]): void {
    this.hooks.command({ op: "plamp", cells });
    this.hooks.offerUndo(cells.length === 1 ? "Laterne" : `${cells.length} Laternen`, { op: "plamp", cells, on: true }, 0);
    this.hooks.sound("demolish");
  }

  private commitDrag(start: number, end: number): void {
    const tool = this.tool;
    if (!tool || tool === "coaster" || tool === "rafting" || tool === "pitbike" || tool === "rotate" || isFlat(tool) || isAct(tool) || bpOf(tool) || pbBpOf(tool)) return;
    const cells = this.dragCells(start, end);
    if (cells.length === 0) return;
    if (tool === "clear") {
      // A single tap on an entertainer sends them home and leaves the path standing.
      if (cells.length === 1 && this.zoo()?.acts?.some((act) => act.tile === cells[0])) {
        this.hooks.command({ op: "actfire", tile: cells[0] });
        this.hooks.sound("demolish");
        return;
      }
      const lamps = this.scene?.lanternsOn(cells) ?? [];
      const grid = this.grid();
      if (lamps.length > 0) this.takeLanterns(lamps);
      // Meadow with nothing but lanterns is done
      if (lamps.length > 0 && !cells.some((tile) => grid?.[tile] !== TILE.grass && grid?.[tile] !== TILE.entrance)) return;
      this.hooks.command({ op: "pclear", cells });
      this.hooks.sound("demolish");
      return;
    }
    const zoo = this.zoo();
    const grid = this.grid();
    // 0.138: meadow under a high enough coaster track is free too.
    const clearance = zoo ? trackClearance(parkRides(zoo)) : null;
    const kind = tool as ParkObject;
    const free = cells.filter((tile) => (zoo?.park && grid && clearance ? canBuildAt(zoo.park, grid, clearance, tile, kind) : grid?.[tile] === TILE.grass));
    if (free.length === 0) {
      const underTrack = !!grid && cells.some((tile) => grid[tile] === TILE.coaster);
      this.notice(underTrack ? "Die Schiene ist hier zu niedrig. Wege, Bänke und Deko passen ab Höhe 2 darunter, Stände, Toiletten und Bäume ab Höhe 3." : "Hier ist schon etwas gebaut.");
      return;
    }
    // Stands and benches face the path by themselves, or the way you turned them (R / ↻).
    const rot = ROTATABLE.includes(kind) && grid ? this.buildRot ?? (free.length === 1 ? autoRot(grid, free[0]) : null) : null;
    this.buildWithUndo({ op: "pbuild", kind: tool as ParkBuild, cells: free, ...(rot !== null ? { rot } : {}) }, free.length > 1 ? `${free.length} × ${nameOf(tool as PkItem)}` : nameOf(tool as PkItem), tool === "entrance" ? null : free);
    this.hooks.sound("place");
  }

  /** Builds and offers to take it back. */
  private buildWithUndo(op: ZooOp, label: string, cells: number[] | null): void {
    const before = this.city?.funds ?? 0;
    this.hooks.command(op);
    const spent = before - (this.city?.funds ?? 0);
    if (spent > 0 && cells) this.hooks.offerUndo(label, { op: "pclear", cells }, spent);
  }

  /** 0.138: does the current tool place something that can be turned (stand, bench, flat ride, pitbike)? */
  private rotatesTool(): boolean {
    const tool = this.tool;
    return !!tool && (isFlat(tool) || tool === "pitbike" || !!pbBpOf(tool) || ROTATABLE.includes(tool as ParkObject));
  }

  /** 0.138: turn the next building 90° (button ↻ or R); the first turn starts from the automatic facing. */
  private turnBuild(): void {
    const grid = this.grid();
    const start = this.buildRot ?? (grid && this.hover >= 0 && this.tool && !isFlat(this.tool) && this.tool !== "pitbike" && !pbBpOf(this.tool) ? autoRot(grid, this.hover) : 0);
    this.buildRot = (start + 1) % 4;
    this.renderBuild();
    this.preview();
    this.hooks.sound("click");
  }

  /** 0.138: Drehen tool — turn a placed stand, bench, toilet, bin, flower bed or flat ride by 90°. */
  private turnExisting(tile: number): void {
    const zoo = this.zoo();
    if (!zoo?.park) return;
    const flat = flatAtTile(zoo.flats, tile);
    if (flat) {
      this.hooks.command({ op: "prot", tile: flat.tile, rot: ((flat.rot ?? 0) + 1) % 4 });
      this.hooks.sound("click");
      return;
    }
    const grid = this.grid();
    if (!grid || !isRotatableCode(tileAt(zoo.park, tile))) {
      this.notice("Tippe auf einen Stand, eine Bank, Toilette, einen Mülleimer, ein Beet oder ein Fahrgeschäft.");
      return;
    }
    this.hooks.command({ op: "prot", tile, rot: (objectRot(zoo.park, grid, tile) + 1) % 4 });
    this.hooks.sound("click");
  }

  /** Path and 1-tile objects: L-shaped line; Abriss: rectangle. */
  private dragCells(start: number, end: number): number[] {
    if (this.tool === "clear") {
      const a = parkXY(start);
      const b = parkXY(end);
      const out: number[] = [];
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x += 1) out.push(parkIndex(x, y));
      return out.slice(0, 400);
    }
    const line = dragLine(start, end);
    if (this.tool !== "path" || !this.wide) return line.slice(0, 400);
    // Two tiles wide: the neighbour to the east (along a row) or south (along a column).
    const out = new Set<number>();
    line.forEach((tile, k) => {
      out.add(tile);
      const { x, y } = parkXY(tile);
      const other = line[k + 1] ?? line[k - 1];
      const horizontal = other !== undefined && parkXY(other).y === y;
      const nx = horizontal ? x : x + 1;
      const ny = horizontal ? y + 1 : y;
      if (nx < PARK_SIZE && ny < PARK_SIZE) out.add(parkIndex(nx, ny));
    });
    return [...out].slice(0, 400);
  }

  /** Habitat anchor so the 5×5 footprint is centred on the cursor (clamped into the park). */
  private anchorFor(tile: number): number {
    const { x, y } = parkXY(tile);
    const ax = Math.max(0, Math.min(PARK_SIZE - HABITAT_TILES, x - 2));
    const ay = Math.max(0, Math.min(PARK_SIZE - HABITAT_TILES, y - 2));
    return parkIndex(ax, ay);
  }

  /** Top-left of a 2×2 footprint that contains the hovered tile (clamped to the park). */
  private flatAnchor(tile: number): number {
    const { x, y } = parkXY(tile);
    const ax = Math.max(0, Math.min(PARK_SIZE - 2, x));
    const ay = Math.max(0, Math.min(PARK_SIZE - 2, y));
    return parkIndex(ax, ay);
  }

  private grid(): Uint8Array | null {
    const zoo = this.zoo();
    return zoo?.park ? occupancy(zoo.park, zoo.habitats, parkRides(zoo)) : null;
  }

  /**
   * Station direction for a hovered tile: among the directions that fit, the one running along
   * the path (most station tiles next to it), the preferred one (R) first on a tie.
   */
  private stationFit(tile: number): { dir: number; problem: string | null } {
    const zoo = this.zoo();
    if (!zoo?.park) return { dir: this.stationDir, problem: "park_none" };
    const grid = blockGrid(zoo.park, zoo.habitats, zoo.coasters ?? [], -1, flatRideRefs(zoo.flats));
    let first: string | null = null;
    let best = -1;
    let bestScore = -1;
    for (let k = 0; k < 4; k += 1) {
      const dir = (this.stationDir + k) % 4;
      const problem = stationProblem(grid, tile, dir);
      if (problem) {
        first ??= problem;
        continue;
      }
      const { x, y } = parkXY(tile);
      let score = 0;
      for (let i = 0; i < 3; i += 1) {
        const tx = x + [0, 1, 0, -1][dir] * i;
        const ty = y + [-1, 0, 1, 0][dir] * i;
        if ([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => {
          const nx = tx + dx;
          const ny = ty + dy;
          return nx >= 0 && ny >= 0 && nx < PARK_SIZE && ny < PARK_SIZE && (grid[parkIndex(nx, ny)] === TILE.path || grid[parkIndex(nx, ny)] === TILE.entrance);
        })) score += 1;
      }
      if (score > bestScore) {
        best = dir;
        bestScore = score;
      }
    }
    return best >= 0 ? { dir: best, problem: null } : { dir: this.stationDir, problem: first };
  }

  /**
   * Direction for a ready-made layout at a hovered tile: the preferred one (R turns it) if the whole
   * circuit fits, else the next direction that does. `problem` is set when none fits.
   */
  private blueprintFit(bp: Blueprint, tile: number): { dir: number; problem: string | null } {
    const zoo = this.zoo();
    if (!zoo?.park) return { dir: this.stationDir, problem: "park_none" };
    const grid = blockGrid(zoo.park, zoo.habitats, zoo.coasters ?? [], -1, flatRideRefs(zoo.flats));
    let first: string | null = null;
    for (let k = 0; k < 4; k += 1) {
      const dir = (this.stationDir + k) % 4;
      const problem = blueprintProblem(grid, tile, dir, bp);
      if (!problem) return { dir, problem: null };
      first ??= problem;
      if (k === 0) first = problem;
    }
    return { dir: this.stationDir, problem: first };
  }

  /** Track editor: preview of the next piece at the open end (only rebuilt when something changed). */
  private editorPreview(): void {
    const scene = this.scene;
    if (!scene) return;
    const id = this.ridePanel.editing ? this.ridePanel.coaster : -1;
    const coaster = id >= 0 ? this.zoo()?.coasters?.find((entry) => entry.id === id) ?? null : null;
    const piece = this.ridePanel.piece;
    const ok = coaster ? this.ridePanel.pieceProblem(coaster, piece) === "" : false;
    const key = coaster ? `${coaster.id}:${coaster.pieces.join("")}:${piece}:${ok}` : "";
    if (key === this.previewKey) return;
    this.previewKey = key;
    scene.coasters.setPreview(coaster, coaster ? piece : null, ok);
    this.renderHint();
    this.followTrackEditor(coaster, piece);
  }

  /** Close, smooth view of the ghost and the open track end, kept in the clear area above the panel. */
  private followTrackEditor(coaster: { station: number; dir: number; pieces: PieceKind[] } | null, piece: PieceKind): void {
    const scene = this.scene;
    if (!scene || !this.ridePanel.editing || !coaster) return;
    const base = trackPath(coaster);
    if (base.closed) {
      // Finished circuit: step back so the whole track is in view.
      const xs = base.points.map((p) => p.x);
      const zs = base.points.map((p) => p.z);
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const span = Math.max(x1 - x0, z1 - z0);
      const narrow = window.innerWidth < window.innerHeight;
      scene.flyTo((x0 + x1) / 2, (z0 + z1) / 2, Math.max(16, span * (narrow ? 2 : 1.35) + 6), 0.7, 0.6, 0, 0.75);
      return;
    }
    const end = base.points[base.points.length - 1];
    if (!end) return;
    let x = end.x;
    let y = end.y;
    let z = end.z;
    const next = trackPath({ ...coaster, pieces: [...coaster.pieces, piece] });
    const index = coaster.pieces.length;
    const ghost = next.points.filter((p) => p.piece === index);
    const tip = ghost[ghost.length - 1];
    // First piece: bias toward the ghost so the station house is not the look target.
    const first = coaster.pieces.length === 0;
    if (tip) {
      const w = first ? 0.28 : 0.5;
      x = end.x * w + tip.x * (1 - w);
      y = end.y * w + tip.y * (1 - w);
      z = end.z * w + tip.z * (1 - w);
    }
    const compact = window.innerWidth <= 1100 || window.innerHeight <= 520;
    // First rail leaves the station: look from above and a bit from the side so the house does not hide the ghost.
    const dist = first ? (compact ? 15 : 17) : compact ? 11 : 13;
    const along = Math.atan2(-end.t[0], -end.t[2]);
    const az = first ? along + 0.85 : along;
    const polar = first ? 0.4 : 0.92;
    // A loop stands in the way when seen from behind: look at it, and at what follows, from the side
    if (piece === "loop" || coaster.pieces.slice(-2).includes("loop")) {
      const wide = window.innerWidth < window.innerHeight ? 8 : 0;
      scene.flyTo(x, z, dist + wide + (piece === "loop" ? 7 : 5), along + 1.15, 0.6, y + (piece === "loop" ? 2 : 1), 1);
      return;
    }
    scene.flyTo(x, z, dist, az, 0.45, y, polar);
  }

  /** Coop: who else is online (for shared seats + nametags). */
  setPeers(peers: { id: string; name: string; slot: number; rideId: number; rideSeat: number }[], self: { id: string; name: string; slot: number }): void {
    this.peers = peers;
    this.selfId = self.id;
    this.selfName = self.name;
    this.selfSlot = self.slot;
    this.syncPlayerRiders();
  }

  /** Free seat on a coaster (peers already riding take theirs). */
  private pickSeat(coasterId: number): number {
    const taken = new Set(
      this.peers
        .filter((peer) => peer.rideId === coasterId && peer.rideSeat >= 0)
        .map((peer) => peer.rideSeat),
    );
    const cars = this.zoo()?.coasters?.find((entry) => entry.id === coasterId)?.cars ?? 4;
    const max = Math.max(4, Math.floor(cars) * 4);
    for (let seat = 0; seat < max; seat += 1) {
      if (!taken.has(seat)) return seat;
    }
    return 0;
  }

  /** Push local + peer Mitfahrer into the coaster layer (figure + nametag). */
  private syncPlayerRiders(): void {
    const scene = this.scene;
    if (!scene) return;
    const hideSelf = scene.ridingId >= 0 && scene.rideCamIndex === 0;
    const riders: { id: string; name: string; coasterId: number; seat: number; slot: number; hideBody?: boolean; avatar?: AvatarConfig }[] = [];
    if (scene.ridingId >= 0 && scene.ridingSeat >= 0 && this.selfId) {
      riders.push({
        id: this.selfId,
        name: this.selfName,
        coasterId: scene.ridingId,
        seat: scene.ridingSeat,
        slot: this.selfSlot,
        avatar: this.selfAvatar,
        hideBody: hideSelf,
      });
    }
    for (const peer of this.peers) {
      if (peer.rideId < 0 || peer.rideSeat < 0) continue;
      riders.push({
        id: peer.id,
        name: peer.name,
        coasterId: peer.rideId,
        seat: peer.rideSeat,
        slot: peer.slot,
      });
    }
    scene.coasters.setPlayerRiders(riders);
  }

  startRide(id: number): boolean {
    const scene = this.scene;
    if (!scene) {
      this.notice("Der Zug fährt gerade nicht – erst Testfahrt oder öffnen.");
      return false;
    }
    const resume = this.walk.active ? { x: this.walk.x, z: this.walk.z, yaw: this.walk.yaw, id } : null;
    // End walk cleanly first (pointer lock, look, walk camera) so it cannot fight the seat camera.
    if (this.walk.active) this.walk.exit();
    const seat = this.pickSeat(id);
    this.selfAvatar = this.hooks.ownAvatar?.();
    if (!scene.startRide(id, seat)) {
      if (resume) this.enterWalkAt(resume.x, resume.z, resume.yaw);
      this.notice("Der Zug fährt gerade nicht – erst Testfahrt oder öffnen.");
      return false;
    }
    this.resumeWalk = resume;
    const coaster = this.zoo()?.coasters?.find((entry) => entry.id === id);
    (this.rideHud.querySelector("#rh-name") as HTMLElement).textContent = coaster?.name ?? "Achterbahn";
    this.rideHud.hidden = false;
    this.rideCamBtn.hidden = false;
    this.showRideCam();
    this.toggleGoals(false);
    this.beginHands(id, coaster?.pieces ?? []);
    document.body.dataset.ride = "on";
    this.hooks.closeHabitat();
    this.syncPlayerRiders();
    return true;
  }

  /** "Hände hoch!": windows at the coaster's drops and loops (local only, the ride itself is untouched). */
  private beginHands(id: number, pieces: readonly string[]): void {
    const scene = this.scene;
    if (!scene) return;
    const seat = scene.coasters.riderAt(id);
    const events = eventKinds(pieces).flatMap((kind, index) => {
      const span = kind ? scene.coasters.pieceSpan(id, index) : null;
      return kind && span ? [{ kind, s0: span.s0, s1: span.s1 }] : [];
    }).sort((a, b) => a.s0 - b.s0);
    const station = this.zoo()?.coasters?.find((entry) => entry.id === id)?.station ?? 0;
    this.hands.begin(`c${id}@${station}`, events, seat?.length ?? 1);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** Next ride camera (button, key C). */
  cycleRideCam(): void {
    if (!this.scene || this.scene.ridingId < 0) return;
    this.scene.cycleRideCam();
    this.showRideCam();
    this.syncPlayerRiders();
    this.hooks.sound("click");
  }

  private showRideCam(): void {
    const name = ParkScene.RIDE_CAMS[this.scene?.rideCamIndex ?? 0];
    const label = this.rideCamBtn.querySelector("#rc-name") as HTMLElement;
    if (label.textContent !== name) label.textContent = name;
  }

  stopRide(): void {
    if (!this.scene || this.scene.ridingId < 0) return;
    const resume = this.resumeWalk;
    this.resumeWalk = null;
    this.scene.stopRide();
    this.lookAt = null;
    this.ridePhoto.end();
    this.hands.end();
    this.rideHud.hidden = true;
    this.rideCamBtn.hidden = true;
    document.body.dataset.ride = "off";
    this.hooks.sound("click");
    this.syncPlayerRiders();
    if (resume) this.returnToWalk(resume);
    requestAnimationFrame(() => this.updateInset());
  }

  /** Current Mitfahren seat for coop presence (−1 = not riding). */
  ridePresence(): { rideId: number; rideSeat: number } {
    if (!this.scene || this.scene.ridingId < 0) return { rideId: -1, rideSeat: -1 };
    return { rideId: this.scene.ridingId, rideSeat: this.scene.ridingSeat };
  }

  private preview(): void {
    this.previewInner();
    this.renderConfirm();
  }

  private previewInner(): void {
    const scene = this.scene;
    if (!scene) return;
    if (this.moving && this.pending) {
      const status = this.pendingStatus();
      const ok = !!status?.ok;
      scene.coasters.setStationGhost(-1, 0, false);
      if (this.moving.flat) {
        const anchor = this.flatAnchor(this.pending.start);
        scene.setGhost(flatTiles(anchor).map((tile) => ({ tile, ok })), null);
        scene.flats.setGhost(this.moving.flat, anchor, ok, this.buildRot ?? 0);
      } else {
        scene.flats.setGhost(null, -1, false);
        scene.setGhost([{ tile: this.pending.start, ok }], null, this.moving.kind as Exclude<ParkObject, "path">, this.buildRot ?? undefined);
      }
      return;
    }
    if (this.walkStart.open) {
      scene.coasters.setStationGhost(-1, 0, false);
      scene.flats.setGhost(null, -1, false);
      const stuff = scene.walkGrid;
      const ok = this.hover >= 0 && stuff ? parkWalkAt(stuff.grid, stuff.posts, this.hover) !== null : false;
      scene.setGhost(this.hover >= 0 ? [{ tile: this.hover, ok }] : [], null);
      return;
    }
    const grid = this.grid();
    const tool = this.tool;
    const bp = bpOf(tool);
    const pbBp = pbBpOf(tool);
    if (tool !== "coaster" && !bp) scene.coasters.setStationGhost(-1, 0, false);
    if (tool !== "pitbike" && !pbBp) scene.pitbikes.setGhost([], false);
    if (!bp && this.bpKey) {
      scene.coasters.setBlueprintGhost(null, false);
      this.bpKey = "";
      this.previewKey = "~";
    }
    if (!grid || !tool) {
      scene.setGhost([], null);
      scene.flats.setGhost(null, -1, false);
      scene.pitbikes.setGhost([], false);
      return;
    }
    if (tool === "pitbike") {
      scene.setGhost([], null);
      scene.flats.setGhost(null, -1, false);
      if (this.hover < 0) {
        scene.pitbikes.setGhost([], false);
        return;
      }
      const dir = this.buildRot ?? 0;
      const ok = pitbikeStartProblem(grid, this.hover, dir) === null && (this.city?.funds ?? 0) >= PITBIKE_START_COST;
      const lay = pitbikeLayout({ start: this.hover, dir, pieces: [] });
      scene.pitbikes.setGhost(lay.tiles, ok);
      return;
    }
    if (pbBp) {
      scene.setGhost([], null);
      scene.flats.setGhost(null, -1, false);
      if (this.hover < 0) {
        scene.pitbikes.setGhost([], false);
        return;
      }
      const dir = this.buildRot ?? 0;
      const ok = pitbikeBlueprintProblem(grid, pbBp, this.hover, dir) === null && (this.city?.funds ?? 0) >= pitbikeBlueprintCost(pbBp);
      const lay = pitbikeLayout({ start: this.hover, dir, pieces: pbBp.pieces });
      scene.pitbikes.setGhost(lay.tiles, ok);
      return;
    }
    if (bp) {
      scene.setGhost([], null);
      scene.flats.setGhost(null, -1, false);
      if (this.hover < 0) {
        this.bpKey = "";
        scene.coasters.setBlueprintGhost(null, false);
        return scene.coasters.setStationGhost(-1, 0, false);
      }
      const fit = this.blueprintFit(bp, this.hover);
      const ok = !fit.problem && (this.city?.funds ?? 0) >= blueprintCost(bp) && (this.city?.steel ?? 0) >= blueprintSteel(bp);
      const key = `${bp.id}:${this.hover}:${fit.dir}:${ok}`;
      scene.coasters.setStationGhost(this.hover, fit.dir, ok);
      if (key !== this.bpKey) {
        this.bpKey = key;
        scene.coasters.setBlueprintGhost({ station: this.hover, dir: fit.dir, pieces: bp.pieces }, ok);
      }
      this.previewKey = "";
      return;
    }
    if (isAct(tool)) {
      scene.coasters.setStationGhost(-1, 0, false);
      scene.flats.setGhost(null, -1, false);
      const zooAct = this.zoo();
      const free = this.hover >= 0 && grid[this.hover] === TILE.path && !zooAct?.acts?.some((act) => act.tile === this.hover) && (this.city?.funds ?? 0) >= costOf(tool);
      scene.setGhost(this.hover >= 0 ? [{ tile: this.hover, ok: free }] : [], null, null);
      return;
    }
    if (tool === "coaster") {
      scene.setGhost([], null);
      scene.flats.setGhost(null, -1, false);
      if (this.hover < 0) return scene.coasters.setStationGhost(-1, 0, false);
      const fit = this.stationFit(this.hover);
      scene.coasters.setStationGhost(this.hover, fit.dir, !fit.problem && (this.city?.funds ?? 0) >= STATION_COST && (this.city?.steel ?? 0) >= STATION_STEEL);
      return;
    }
    if (isHabitat(tool)) {
      if (this.hover < 0) return scene.setGhost([], null);
      const anchor = this.anchorFor(this.hover);
      const ok = habitatFits(anchor) && habitatTiles(anchor).every((tile) => grid[tile] === TILE.grass) && (this.city?.funds ?? 0) >= costOf(tool);
      scene.setGhost([], { anchor, ok });
      scene.flats.setGhost(null, -1, false);
      return;
    }
    const kind = flatKindOf(tool);
    if (kind) {
      scene.coasters.setStationGhost(-1, 0, false);
      if (this.hover < 0) {
        scene.setGhost([], null);
        scene.flats.setGhost(null, -1, false);
        return;
      }
      const anchor = this.flatAnchor(this.hover);
      const problem = flatProblem(grid, anchor);
      const ok = !problem && (this.city?.funds ?? 0) >= FLAT_INFO[kind].cost;
      scene.setGhost(flatTiles(anchor).map((tile) => ({ tile, ok })), null);
      scene.flats.setGhost(kind, anchor, ok, this.buildRot ?? 0);
      return;
    }
    scene.flats.setGhost(null, -1, false);
    const zoo = this.zoo();
    if (tool === "rotate") {
      const flat = this.hover >= 0 ? flatAtTile(zoo?.flats, this.hover) : null;
      const tiles = flat ? flatTiles(flat.tile) : this.hover >= 0 ? [this.hover] : [];
      const ok = !!flat || (this.hover >= 0 && !!zoo?.park && isRotatableCode(tileAt(zoo.park, this.hover)));
      scene.setGhost(tiles.map((tile) => ({ tile, ok })), null);
      return;
    }
    const cells = this.drag ? this.dragCells(this.drag.start, this.drag.tile) : this.pending ? this.dragCells(this.pending.start, this.pending.end) : this.hover >= 0 ? [this.hover] : [];
    const clearance = zoo ? trackClearance(parkRides(zoo)) : null;
    const object = tool === "clear" || tool === "path" || tool === "entrance" ? null : (tool as Exclude<ParkObject, "path">);
    const ghostRot = object && cells.length === 1 ? this.buildRot ?? autoRot(grid, cells[0]) : undefined;
    scene.setGhost(
      cells.map((tile) => ({
        tile,
        ok: tool === "clear"
          ? grid[tile] !== TILE.grass && grid[tile] !== TILE.entrance
          : tool === "entrance"
            ? isEdge(tile) && (grid[tile] === TILE.grass || grid[tile] === TILE.path) && tile !== zoo?.park?.entrance
            : zoo?.park && clearance ? canBuildAt(zoo.park, grid, clearance, tile, tool as ParkObject) : grid[tile] === TILE.grass,
      })),
      null,
      object,
      ghostRot,
    );
  }

  // ------------------------------------------------------------ bars

  private onAction(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!target) return;
    const act = target.dataset.act;
    if (act === "enter") this.openSoon();
    else if (act === "close-gate") this.hideGate();
    else if (act === "back") this.close();
    else if (act === "topmenu") this.toggleTopMenu();
    else if (act === "test-brawl") {
      this.hooks.sound("click");
      const info = this.scene?.triggerTestBrawl();
      if (info && info.participantIds.length > 0) {
        this.ridePanel.hide();
        this.hooks.closeHabitat();
        this.guestPanel.hide();
        this.openBrawlChoice(info);
        this.showBrawlNotice("Streit im Park! Schlichten, Polizei rufen oder selbst kämpfen!");
      } else {
        this.showBrawlNotice("Kein begehbarer Weg im Park – baue zuerst Wege für Besucher.");
      }
    }
    else if (act === "zoom-in") this.scene?.zoom(Math.exp(-0.14));
    else if (act === "zoom-out") this.scene?.zoom(Math.exp(0.14));
    else if (act === "stats") this.toggleStats(!this.statsOpen);
    else if (act === "pan") {
      this.hooks.togglePan();
      this.syncCamButtons();
      this.hooks.sound("click");
    } else if (act === "orbit") {
      this.hooks.toggleOrbit();
      this.syncCamButtons();
      this.hooks.sound("click");
    } else if (act === "stats") this.toggleStats(!this.statsOpen);
    else if (act === "board") this.toggleBoard(!this.boardOpen);
    else if (act === "dev") {
      this.toggleTopMenu(false);
      openDevMenu();
    }
    else if (act === "goals") this.toggleGoals(!this.goalsOpen);
    else if (act === "zoo") {
      this.toggleTopMenu(false);
      if (this.statsOpen) this.toggleStats(false);
      if (this.boardOpen) this.toggleBoard(false);
      if (this.goalsOpen) this.toggleGoals(false);
      if (this.staffPanel.open) this.toggleStaff(false);
      this.ridePanel.hide();
      this.pitbikePanel.hide();
      this.hooks.zoo();
      this.hooks.sound("click");
    }
    else if (act === "walk") {
      if (this.walk.active) this.walk.exit();
      else if (this.walkStart.open) this.cancelWalkStart();
      else this.beginWalkStart();
    }
    else if (act === "fb-filter") {
      this.boardFilter = (target.dataset.cat as FbCategory | "all") ?? "all";
      const zoo = this.zoo();
      if (zoo) this.renderBoard(zoo);
      this.hooks.sound("click");
    } else if (act === "fb-open") {
      this.openFeedback(target);
    } else if (act === "fb-back") {
      this.boardPick = null;
      const zoo = this.zoo();
      if (zoo) this.renderBoard(zoo);
      this.hooks.sound("click");
    } else if (act === "fb-go") this.locate({ kind: target.dataset.kind as FbTarget["kind"], tile: Number(target.dataset.tile), id: target.dataset.id ? Number(target.dataset.id) : undefined, label: target.dataset.label ?? "" });
    else if (act === "sub") {
      this.subTab = target.dataset.sub ?? "";
      this.renderBuild();
      this.hooks.sound("click");
    } else if (act === "fold") {
      this.folded = !this.folded;
      this.renderBuild();
      this.hooks.sound("click");
    } else if (act === "tab") {
      const next = target.dataset.tab ?? "habitat";
      // Tapping the open category again folds/unfolds the menu (one thumb, like the city menu).
      if (next === this.tab && !this.tool) this.folded = !this.folded;
      else this.folded = false;
      this.tab = next;
      this.renderBuild();
      this.hooks.sound("click");
      if (this.tab === "staff") this.toggleStaff(!(this.staffPanel.open && this.folded));
    } else if (act === "rot" && !bpOf(this.tool) && this.rotatesTool()) {
      this.turnBuild();
    } else if (act === "rot") {
      this.stationDir = (this.stationDir + 1) % 4;
      this.renderBuild();
      this.preview();
      this.hooks.sound("click");
    } else if (act === "wide") {
      this.wide = !this.wide;
      if (this.tool !== "path") this.setTool("path");
      else {
        this.renderBuild();
        this.renderHint();
      }
      this.hooks.sound("click");
    } else if (act === "tool") {
      const tool = (target.dataset.tool || null) as ParkTool;
      this.setTool(this.tool === tool ? null : tool);
      this.hooks.sound("click");
    } else if (act === "janitor") {
      const n = this.zoo()?.janitors ?? 0;
      const action = this.city ? hireAction(this.city, "janitor", n, JANITOR.max) : null;
      if (action?.kind === "post") this.hooks.command({ op: "spost", role: "janitor" });
      else {
        this.hooks.command({ op: "janitor", hire: true });
        this.hireFx("janitor");
      }
      this.renderBuild();
      this.hooks.sound(action?.kind === "post" ? "click" : "place");
    } else if (act === "staff-act") {
      const kind = target.dataset.kind === "mascot" ? "mascot" : "artist";
      const n = this.zoo()?.acts?.length ?? 0;
      const action = this.city ? hireAction(this.city, kind, n, 8) : null;
      if (action && (action.kind === "hire" || action.kind === "applied")) {
        this.setTool(this.tool === (`act:${kind}` as ParkTool) ? null : (`act:${kind}` as ParkTool));
        this.hooks.sound("click");
      } else {
        this.hooks.command({ op: "spost", role: kind });
        this.renderBuild();
        this.hooks.sound("click");
      }
    } else if (act === "mechanic") {
      const n = this.zoo()?.mechanics?.length ?? 0;
      if (n >= MECH.max) this.notice(`Mehr als ${MECH.max} Mechaniker braucht der Park nicht.`);
      else if ((this.city?.funds ?? 0) < MECH.cost) this.notice(`Ein Mechaniker kostet ${euro.format(MECH.cost)} €.`);
      else {
        this.hooks.command({ op: "mech", hire: true });
        this.hooks.sound("place");
        this.hireFx("mechanic");
      }
      this.renderBuild();
    } else if (act === "janitor-fire") {
      this.hooks.command({ op: "janitor", hire: false });
      this.renderBuild();
      this.hooks.sound("demolish");
    } else if (act === "fp-place") {
      const cv = this.overlay.querySelector<HTMLCanvasElement>("#park-canvas");
      if (cv) {
        const rect = cv.getBoundingClientRect();
        this.walkAct(rect.left + rect.width * 0.5, rect.top + rect.height * 0.53);
      }
    } else if (act === "select") {
      this.movePick = false;
      this.cancelPending();
      this.setTool(null);
    }
    else if (act === "clear") this.setTool(this.tool === "clear" ? null : "clear");
    else if (act === "move-tool") {
      const on = !this.movePick;
      this.setTool(null);
      this.cancelPending();
      this.movePick = on;
      if (on) this.notice("Verschieben: tippe auf einen Stand, eine Bank, Deko oder ein Fahrgeschäft.");
      this.renderBuild();
    } else if (act === "rotate-tool") {
      this.setTool(this.tool === "rotate" ? null : "rotate");
      this.hooks.sound("click");
    }
    else if (act === "ride-exit") this.stopRide();
    else if (act === "ride-cam") this.cycleRideCam();
  }

  setTool(tool: ParkTool): void {
    if (tool !== this.tool) this.buildRot = null;
    if (tool && tool !== "clear" && tool !== "rotate") {
      this.recentTools = [tool, ...this.recentTools.filter((entry) => entry !== tool)].slice(0, 6);
      saveRecent(this.recentTools);
    }
    this.tool = tool;
    // 0.138.1: the menu follows the held tool (e.g. picked from "Zuletzt" or a hotkey), so tiles and
    // the action bar never show two different things.
    if (tool && this.tab !== "recent") {
      const owner = tabOfTool(tool);
      if (owner) {
        this.tab = owner.tab;
        if (owner.sub) this.subTab = owner.sub;
        this.folded = false;
      }
    }
    if (tool) {
      this.hooks.closeHabitat();
      this.ridePanel.hide();
      this.guestPanel.hide();
    }
    this.drag = null;
    this.pending = null;
    if (tool) {
      this.moving = null;
      this.movePick = false;
    }
    this.renderBuild();
    this.renderHint();
    // 0.139: show the footprint at once — mobile parks the ghost mid-screen with the confirm bar,
    // desktop starts it there and then follows the mouse.
    if (this.placeable() && this.scene) {
      const mid = this.scene.pick(window.innerWidth / 2, window.innerHeight * 0.42).tile;
      if (mid >= 0) {
        this.hover = mid;
        if (window.matchMedia("(pointer: coarse)").matches && !this.walk.active && buildAsks()) this.pending = { start: mid, end: mid };
      }
    }
    this.preview();
    this.overlay.dataset.tool = tool ?? "select";
  }

  /** 0.139: tools that place a stand, ride, bench, decoration or enclosure (preview → ✓ Bauen). */
  private placeable(): boolean {
    const tool = this.tool;
    if (!tool || typeof tool !== "string") return false;
    if (isFlat(tool) || isHabitat(tool)) return true;
    if (tool === "path" || tool === "entrance" || tool === "clear" || tool === "rotate" || tool === "coaster" || isAct(tool) || bpOf(tool)) return false;
    return (PARK_OBJECTS as readonly string[]).includes(tool);
  }

  private setPending(start: number, end: number): void {
    this.pending = { start, end };
    this.hover = start;
    if (!buildAsks()) {
      // Straight away; what does not fit says why and leaves the tool in the hand
      if (this.pendingStatus()?.ok !== false) return this.commitPending();
      this.commitPending();
      if (!this.moving) this.pending = null;
      this.preview();
      return;
    }
    this.hooks.sound("click");
    this.preview();
  }

  private cancelPending(): void {
    const wasMove = !!this.moving;
    this.longMove = null;
    this.scene?.setMoveSource(-1);
    this.pending = null;
    this.moving = null;
    this.hover = -1;
    if (wasMove) this.buildRot = null;
    this.preview();
    this.renderHint();
  }

  /** Start moving a placed stand / bench / decoration or a flat ride (from its info window). */
  startMove(tile: number): void {
    const zoo = this.zoo();
    if (!zoo?.park) return;
    const flat = flatAtTile(zoo.flats, tile);
    const grid = this.grid();
    if (flat) {
      this.setTool(null);
      this.moving = { from: flat.tile, kind: null, flat: flat.kind, id: flat.id };
      this.buildRot = flat.rot ?? 0;
    } else {
      const code = tileAt(zoo.park, tile);
      const kind = (PARK_OBJECTS as readonly ParkObject[]).find((entry) => PARK_INFO[entry].code === code && entry !== "path" && entry !== "entrance");
      if (!kind || !grid) return;
      this.setTool(null);
      this.moving = { from: tile, kind, flat: null, id: -1 };
      this.buildRot = ROTATABLE.includes(kind) ? objectRot(zoo.park, grid, tile) : null;
    }
    this.ridePanel.hide();
    this.pending = { start: this.moving.from, end: this.moving.from };
    this.hover = this.moving.from;
    this.notice("Verschieben: neuen Platz antippen, dann ✓ Hier hin.");
    this.preview();
  }

  /** What the pending placement would do: fits?, the blocking reason, a gentle hint, size, price. */
  private pendingStatus(): { ok: boolean; reason: string; hint: string; size: string; name: string; cost: number } | null {
    const pending = this.pending;
    const grid0 = this.grid();
    const zoo = this.zoo();
    if (!pending || !grid0 || !zoo?.park) return null;
    const funds = this.city?.funds ?? 0;
    const moving = this.moving;
    const grid = new Uint8Array(grid0);
    if (moving?.flat) for (const tile of flatTiles(moving.from)) grid[tile] = TILE.grass;
    if (moving?.kind) grid[moving.from] = TILE.grass;
    const flatKind = moving?.flat ?? (this.tool ? flatKindOf(this.tool) : null);
    if (flatKind) {
      const anchor = this.flatAnchor(pending.start);
      const problem = flatProblem(grid, anchor);
      const cost = moving ? 0 : FLAT_INFO[flatKind].cost;
      const reason = problem === "flat_edge" ? "Zu nah am Rand" : problem ? "Zu wenig Platz – hier steht schon etwas" : funds < cost ? "Zu wenig Geld" : "";
      const hint = !reason && !flatHasPath(grid, anchor) ? "Noch kein Weg – Gäste kommen nicht hin" : "";
      return { ok: !reason, reason, hint, size: "2×2", name: FLAT_INFO[flatKind].name, cost };
    }
    const tool = this.tool;
    if (tool && isHabitat(tool)) {
      const anchor = this.anchorFor(pending.start);
      const fits = habitatFits(anchor);
      const free = fits && habitatTiles(anchor).every((tile) => grid[tile] === TILE.grass);
      const cost = costOf(tool);
      const reason = !fits ? "Passt hier nicht in den Park" : !free ? "Zu wenig Platz – hier steht schon etwas" : funds < cost ? "Zu wenig Geld" : "";
      return { ok: !reason, reason, hint: "", size: "5×5", name: HABITAT_INFO[tool].short, cost };
    }
    const kind = moving?.kind ?? (this.placeable() ? (tool as ParkObject) : null);
    if (!kind) return null;
    const cells = moving ? [pending.start] : this.dragCells(pending.start, pending.end);
    const clearance = trackClearance(parkRides(zoo));
    const free = cells.filter((tile) => canBuildAt(zoo.park!, grid, clearance, tile, kind));
    const cost = moving ? 0 : free.length * PARK_INFO[kind].cost;
    const underTrack = cells.some((tile) => grid[tile] === TILE.coaster);
    const reason = free.length === 0 ? (underTrack ? "Schiene zu niedrig" : "Hier steht schon etwas") : funds < cost ? "Zu wenig Geld" : "";
    let hint = "";
    if (!reason && free.length < cells.length) hint = `${free.length} von ${cells.length} Feldern frei`;
    const needsGuests = kind === "food" || kind === "drink" || kind === "souvenir" || kind === "toilet" || kind === "bench" || kind === "bin";
    if (!reason && !hint && needsGuests && free.length === 1) {
      const { x, y } = parkXY(free[0]!);
      const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => inPark(x + dx!, y + dy!) && walkable(grid[parkIndex(x + dx!, y + dy!)]));
      if (!near) hint = "Noch kein Weg – Gäste kommen nicht hin";
    }
    const xs = cells.map((tile) => parkXY(tile).x);
    const ys = cells.map((tile) => parkXY(tile).y);
    const size = `${Math.max(...xs) - Math.min(...xs) + 1}×${Math.max(...ys) - Math.min(...ys) + 1}`;
    return { ok: !reason, reason, hint, size, name: PARK_INFO[kind].name, cost };
  }

  private renderConfirm(): void {
    const status = this.pendingStatus();
    if (!status) {
      this.confirmBar?.hide();
      return;
    }
    if (!this.confirmBar) {
      this.confirmBar = mountBuildConfirmBar(this.overlay, {
        id: "pk-confirm",
        theme: "park",
        onConfirm: () => this.commitPending(),
        onCancel: () => this.cancelPending(),
        onRotate: () => this.turnBuild(),
        onAlways: () => this.notice(BUILD_ASK_OFF),
        bottomOffset: () => {
          const build = this.overlay.querySelector<HTMLElement>(".pk-build");
          const top = build && build.offsetParent ? build.getBoundingClientRect().top : window.innerHeight - 250;
          return window.innerHeight - top + 10;
        },
      });
    }
    const canRotate = this.moving ? !!this.moving.flat || (this.moving.kind ? ROTATABLE.includes(this.moving.kind) : false) : this.rotatesTool();
    const confirmLabel = this.moving ? "Hier hin" : `Bauen${status.cost ? " · " + euro.format(status.cost) + " €" : ""}`;
    const line = status.reason || status.hint || (this.moving ? "Neuen Platz antippen" : "Passt. Woanders tippen verschiebt die Vorschau.");
    this.confirmBar.update({
      ok: status.ok,
      size: status.size,
      name: status.name,
      confirmLabel,
      line,
      tone: status.reason ? "bad" : status.hint ? "warn" : "good",
      canRotate,
    });
  }

  private commitPending(): void {
    const pending = this.pending;
    const status = this.pendingStatus();
    if (!pending || !status) return;
    if (!status.ok) {
      this.hooks.sound("reject");
      this.notice(status.reason);
      return;
    }
    const moving = this.moving;
    const tool = this.tool;
    if (moving) {
      const to = moving.flat ? this.flatAnchor(pending.start) : pending.start;
      const park = this.zoo()?.park;
      const rot = moving.flat ? flatAtTile(this.zoo()?.flats, moving.from)?.rot ?? 0 : park?.rot?.[moving.from];
      this.hooks.command({ op: "pmove", from: moving.from, to, ...(this.buildRot !== null ? { rot: this.buildRot } : {}) });
      this.hooks.offerUndo("Verschoben", { op: "pmove", from: to, to: moving.from, ...(rot !== undefined ? { rot } : {}) }, 0);
      this.hooks.sound("place");
      this.moving = null;
      this.buildRot = null;
    } else if (tool && flatKindOf(tool)) {
      const anchor = this.flatAnchor(pending.start);
      this.pendingFlat = anchor;
      this.buildWithUndo({ op: "fplace", kind: flatKindOf(tool)!, tile: anchor, ...(this.buildRot !== null && this.buildRot > 0 ? { rot: this.buildRot } : {}) }, nameOf(tool as PkItem), [anchor]);
      this.hooks.sound("place");
    } else if (tool && isHabitat(tool)) {
      this.buildWithUndo({ op: "pbuild", kind: tool, cells: [this.anchorFor(pending.start)] }, nameOf(tool as PkItem), [this.anchorFor(pending.start)]);
      this.hooks.sound("place");
    } else {
      this.commitDrag(pending.start, pending.end);
    }
    this.pending = null;
    this.preview();
  }

  private toggleStats(open: boolean): void {
    if (open && this.boardOpen) this.toggleBoard(false);
    if (open && this.goalsOpen) this.toggleGoals(false);
    if (open && this.staffPanel.open) this.toggleStaff(false);
    this.statsOpen = open;
    this.stats.hidden = !open;
    this.overlay.classList.toggle("stats-on", open);
    (this.overlay.querySelector(".pk-statbtn") as HTMLElement).setAttribute("aria-expanded", String(open));
    const zoo = this.zoo();
    if (open && zoo) this.renderStats(zoo);
    this.updateInset();
  }

  // ------------------------------------------------------------ first person (Zu Fuß)

  /** "Zu Fuß": pick a path tile, then walk at eye height. */
  beginWalkStart(): boolean {
    const scene = this.scene;
    if (!scene || this.walk.active || scene.ridingId >= 0 || this.walkStart.open) return false;
    this.hooks.closeHabitat();
    this.ridePanel.hide();
    this.toggleStats(false);
    this.toggleBoard(false);
    this.toggleGoals(false);
    this.toggleStaff(false);
    if (this.tool) this.setTool(null);
    this.walkStart.show();
    this.preview();
    return true;
  }

  private cancelWalkStart(): void {
    if (!this.walkStart.open) return;
    this.walkStart.hide();
    this.preview();
  }

  /** Previous auto-start: a path near the view, else the gate (e2e hook). */
  startWalk(): boolean {
    const scene = this.scene;
    if (!scene || this.walk.active || scene.ridingId >= 0) return false;
    const grid = scene.walkGrid;
    const entrance = this.zoo()?.park?.entrance ?? parkIndex(PARK_SIZE >> 1, PARK_SIZE - 1);
    const from = Math.abs(scene.target.x) > PARK_HALF_WORLD || Math.abs(scene.target.z) > PARK_HALF_WORLD ? tileWorld(entrance) : { x: scene.target.x, z: scene.target.z };
    const at = parkStart(grid.grid, grid.posts, from.x, from.z) ?? parkStart(grid.grid, grid.posts, tileWorld(entrance).x, tileWorld(entrance).z);
    if (!at) return false;
    return this.poseWalkStart(at.x, at.z, scene.azimuth);
  }

  /** Banner: start on a path at the gate. */
  private enterWalkDefault(): boolean {
    const scene = this.scene;
    if (!scene || this.walk.active || scene.ridingId >= 0) return false;
    const grid = scene.walkGrid;
    const entrance = this.zoo()?.park?.entrance ?? parkIndex(PARK_SIZE >> 1, PARK_SIZE - 1);
    const gate = tileWorld(entrance);
    const at = parkStart(grid.grid, grid.posts, gate.x, gate.z);
    if (!at) {
      if (this.walkStart.open) this.walkStart.bump("Am Eingang ist kein freier Weg.");
      return false;
    }
    return this.poseWalkStart(at.x, at.z, scene.azimuth);
  }

  private poseWalkStart(x: number, z: number, fallbackYaw: number): boolean {
    const scene = this.scene;
    if (!scene) return false;
    const grid = scene.walkGrid;
    const tx = Math.floor((x + PARK_HALF_WORLD) / PARK_TILE);
    const ty = Math.floor((z + PARK_HALF_WORLD) / PARK_TILE);
    const pose = parkWalkAt(grid.grid, grid.posts, parkIndex(tx, ty), fallbackYaw) ?? { x, z, yaw: fallbackYaw };
    return this.commitWalkStart(pose.x, pose.z, pose.yaw);
  }

  private tryWalkStart(tile: number): boolean {
    const scene = this.scene;
    if (!scene) return false;
    const grid = scene.walkGrid;
    const start = parkWalkAt(grid.grid, grid.posts, tile, scene.azimuth);
    if (!start) {
      this.walkStart.bump("Hier kann man nicht laufen. Tippe auf einen Weg.");
      return false;
    }
    return this.commitWalkStart(start.x, start.z, start.yaw);
  }

  /** Handy: arm a long-press that opens the Zu Fuß context menu. */
  private armWalkHold(event: PointerEvent): void {
    this.clearWalkHold();
    if (event.button !== 0) return;
    if (!this.scene || this.walk.active || this.scene.ridingId >= 0 || this.walkStart.open) return;
    if (this.tool || this.hooks.build() || this.ridePanel.editing || this.pending) return;
    const tile = this.scene.pick(event.clientX, event.clientY).tile;
    // 0.140: a long press on a stand / ride / bench / deco picks it up (also with the mouse); elsewhere Zu Fuß (touch only).
    if (!this.movableTile(tile) && (!isCompactHud() || event.pointerType === "mouse")) return;
    this.walkHoldId = event.pointerId;
    this.walkHoldX = event.clientX;
    this.walkHoldY = event.clientY;
    this.walkHoldTile = tile;
    this.walkHoldTimer = window.setTimeout(() => this.longPress(), MAP_LONG_PRESS_MS);
  }

  private clearWalkHold(): void {
    if (this.walkHoldTimer) window.clearTimeout(this.walkHoldTimer);
    this.walkHoldTimer = 0;
    this.walkHoldId = -1;
    this.walkHoldTile = -1;
  }

  /** A placed stand, bench, decoration or flat ride at this tile (paths, track, gates and enclosures stay). */
  private movableTile(tile: number): boolean {
    const zoo = this.zoo();
    if (tile < 0 || !zoo?.park) return false;
    if (flatAtTile(zoo.flats, tile)) return true;
    const code = tileAt(zoo.park, tile);
    const kind = (PARK_OBJECTS as readonly ParkObject[]).find((entry) => PARK_INFO[entry].code === code && entry !== "path" && entry !== "entrance");
    return !!kind && !isHabitat(kind);
  }

  /** Long press landed: lift a movable object under the finger, or open the Zu Fuß menu. */
  private longPress(): void {
    const tile = this.walkHoldTile;
    const id = this.walkHoldId;
    if (!this.movableTile(tile) || !this.scene) {
      this.openWalkMenu();
      return;
    }
    this.walkHoldTimer = 0;
    this.walkHoldId = -1;
    this.walkHoldTile = -1;
    this.walkMenuArmed = true;
    this.pan = null;
    try {
      navigator.vibrate?.(18);
    } catch {
      /* ignore */
    }
    this.startMove(tile);
    if (!this.moving) return;
    this.longMove = { id, from: this.moving.from };
    this.scene.setMoveSource(this.moving.from);
    this.notice("Halten und ziehen – loslassen setzt ab.");
  }

  /** Finger moved while carrying an object: the ghost follows (green fits, red with reason). */
  private longMoveTo(x: number, y: number): void {
    const tile = this.scene?.pick(x, y).tile ?? -1;
    if (tile < 0 || !this.pending || (this.pending.start === tile && this.pending.end === tile)) return;
    this.pending = { start: tile, end: tile };
    this.hover = tile;
    this.preview();
  }

  /** Finger lifted: drop it there when it fits, otherwise keep the ✓/✕ bar with the reason. */
  private longMoveEnd(cancelled: boolean): void {
    const carry = this.longMove;
    this.longMove = null;
    if (!carry) return;
    this.scene?.setMoveSource(-1);
    if (cancelled || !this.pending || !this.moving) {
      this.cancelPending();
      return;
    }
    const status = this.pendingStatus();
    const target = this.moving.flat ? this.flatAnchor(this.pending.start) : this.pending.start;
    if (target === carry.from) {
      // Not moved: leave the bar so it can be dragged again or cancelled.
      this.notice("Neuen Platz antippen oder ziehen, dann ✓ Hier hin.");
      this.preview();
      return;
    }
    if (status?.ok) this.commitPending();
    else {
      this.hooks.sound("reject");
      if (status?.reason) this.notice(status.reason);
      this.preview();
    }
  }

  private openWalkMenu(): void {
    this.walkHoldTimer = 0;
    const tile = this.walkHoldTile;
    const x = this.walkHoldX;
    const y = this.walkHoldY;
    this.walkHoldId = -1;
    this.walkHoldTile = -1;
    this.walkMenuArmed = true;
    // Drop the pending pan so the remaining hold does not drag the camera under the menu.
    this.pan = null;
    try {
      navigator.vibrate?.(12);
    } catch {
      /* ignore */
    }
    this.walkMenu.show(x, y, [
      {
        id: "walk",
        label: "Zu Fuß",
        iconHtml: fbIcon("walk", 18),
        onPick: () => {
          if (!this.scene || tile < 0) {
            this.hooks.sound("click");
            return;
          }
          const grid = this.scene.walkGrid;
          const start = parkWalkAt(grid.grid, grid.posts, tile, this.scene.azimuth);
          if (!start) {
            this.hooks.sound("click");
            return;
          }
          this.commitWalkStart(start.x, start.z, start.yaw);
        },
      },
    ]);
  }

  private commitWalkStart(x: number, z: number, yaw: number): boolean {
    if (!this.scene || this.walk.active) return false;
    this.clearWalkHold();
    this.walkMenu.hide();
    this.walkStart.hide();
    this.preview();
    this.enterWalkAt(x, z, yaw);
    return this.walk.active;
  }

  private enterWalkAt(x: number, z: number, yaw: number): void {
    if (!this.scene || this.walk.active) return;
    this.overlay.classList.add("walking");
    this.walk.enter(x, z, yaw);
    // Keep the build bar reachable while walking, folded by default so mobile joystick stays unobstructed.
    this.folded = true;
    this.renderBuild();
    this.renderHint();
  }

  /** After leaving a ride that started from Zu Fuß: stand on a path at the station, at eye height, looking at the ride. */
  private returnToWalk(saved: { x: number; z: number; yaw: number; id: number }): void {
    const scene = this.scene;
    if (!scene) return;
    const grid = scene.walkGrid;
    const coaster = this.zoo()?.coasters?.find((entry) => entry.id === saved.id);
    const spots: { x: number; z: number }[] = [];
    if (coaster) {
      const station = stationTiles(coaster.station, coaster.dir);
      const consider = [...(coaster.queue ?? [])];
      for (const tile of station) {
        const { x, y } = parkXY(tile);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
          consider.push(parkIndex(nx, ny));
        }
      }
      for (const tile of consider) {
        if (tile < 0 || tile >= PARK_SIZE * PARK_SIZE || !walkable(grid.grid[tile])) continue;
        const at = tileWorld(tile);
        if (!parkBlocked(grid.grid, grid.posts, at.x, at.z, 0.7)) spots.push(at);
      }
    }
    const nearSaved = !parkBlocked(grid.grid, grid.posts, saved.x, saved.z, 0.7);
    let at: { x: number; z: number } | null = null;
    let yaw = saved.yaw;
    if (spots.length > 0) {
      const keep = nearSaved && spots.some((spot) => Math.hypot(spot.x - saved.x, spot.z - saved.z) < PARK_TILE * 1.6);
      at = keep ? { x: saved.x, z: saved.z } : spots.reduce((best, spot) => {
        const target = coaster ? tileWorld(coaster.station) : saved;
        const d = Math.hypot(spot.x - target.x, spot.z - target.z);
        const bd = Math.hypot(best.x - target.x, best.z - target.z);
        return d < bd ? spot : best;
      });
      if (coaster) {
        const st = tileWorld(coaster.station);
        yaw = Math.atan2(at.x - st.x, at.z - st.z);
      }
    } else {
      at = parkStart(grid.grid, grid.posts, saved.x, saved.z);
    }
    if (!at) return;
    this.enterWalkAt(at.x, at.z, yaw);
  }

  /** Escape while walking: close open panels first, then leave walk. */
  private walkEscape(): boolean {
    if (this.ridePanel.editing) {
      this.ridePanel.setEditing(false);
      return true;
    }
    if (this.ridePanel.open) {
      this.ridePanel.hide();
      return true;
    }
    if (this.pitbikePanel.open) {
      this.pitbikePanel.hide();
      return true;
    }
    if (this.boardOpen) {
      this.toggleBoard(false);
      return true;
    }
    if (this.goalsOpen) {
      this.toggleGoals(false);
      return true;
    }
    if (this.statsOpen) {
      this.toggleStats(false);
      return true;
    }
    if (this.staffPanel.open) {
      this.toggleStaff(false);
      return true;
    }
    if (document.body.dataset.zoo === "on") {
      this.hooks.closeHabitat();
      return true;
    }
    if (this.tool) {
      this.setTool(null);
      return true;
    }
    return false;
  }

  /** First-person click: build with the active tool, or open what you look at. */
  private walkAct(clientX: number, clientY: number): boolean {
    if (this.hooks.build()) return this.buildClick(clientX, clientY);
    if (this.tool) {
      const tile = this.scene?.pick(clientX, clientY).tile ?? -1;
      if (tile < 0) return false;
      const stroke =
        this.tool !== "entrance" &&
        this.tool !== "coaster" &&
        this.tool !== "rafting" &&
        this.tool !== "pitbike" &&
        !isFlat(this.tool) &&
        !isAct(this.tool) &&
        !bpOf(this.tool) &&
        !pbBpOf(this.tool) &&
        !isHabitat(this.tool);
      if (stroke) {
        if (!this.clearLantern(clientX, clientY, 24)) this.commitDrag(tile, tile);
        return false;
      }
      this.click(clientX, clientY);
      return false;
    }
    return this.walkPick(clientX, clientY);
  }

  /** Click / tap while walking (select mode): the board, an animal, a habitat, stand, gate or ride opens its panel. */
  private walkPick(clientX: number, clientY: number): boolean {
    const scene = this.scene;
    const zoo = this.zoo();
    if (!scene || !zoo?.park) return false;
    const hit = scene.pickWalk(clientX, clientY, 16);
    if (hit.board) {
      this.hooks.sound("click");
      this.toggleBoard(true);
      return true;
    }
    const id = scene.pickAnimal(clientX, clientY, undefined, 12);
    if (id >= 0) {
      this.ridePanel.hide();
      this.hooks.sound("click");
      this.hooks.animal(id);
      return true;
    }
    return this.openTile(hit.tile);
  }

  /** Open what stands on a park tile (ride, habitat, gate, stand). */
  private openTile(tile: number): boolean {
    const zoo = this.zoo();
    if (!zoo?.park || tile < 0) return false;
    const coaster = coasterAtTile(zoo.coasters, tile);
    if (coaster) {
      this.hooks.sound("click");
      this.ridePanel.showCoaster(this.city!, coaster.id);
      return true;
    }
    const pbTrack = pitbikeAtTile(zoo.pitbikes, tile);
    if (pbTrack) {
      this.ridePanel.hide();
      this.hooks.sound("click");
      this.pitbikePanel.show(this.city!, pbTrack.id, !pitbikeLayout(pbTrack).closed);
      return true;
    }
    const flat = flatAtTile(zoo.flats, tile);
    if (flat) {
      this.hooks.sound("click");
      this.ridePanel.showFlat(this.city!, flat.id);
      return true;
    }
    const habitat = habitatAtTile(zoo.habitats, tile);
    if (habitat) {
      this.ridePanel.hide();
      this.hooks.sound("click");
      this.hooks.habitat(habitat.cell);
      return true;
    }
    const code = occupancy(zoo.park, zoo.habitats, parkRides(zoo))[tile];
    if (code === TILE.entrance) {
      this.hooks.sound("click");
      this.ridePanel.showGate(this.city!);
      return true;
    }
    if (STANDS.some((entry) => PARK_INFO[entry].code === code)) {
      this.hooks.sound("click");
      this.ridePanel.showStand(this.city!, tile);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ Parkwertung (Sterne) und Ziele

  private toggleGoals(open: boolean): void {
    if (open && this.statsOpen) this.toggleStats(false);
    if (open && this.boardOpen) this.toggleBoard(false);
    if (open && this.staffPanel.open) this.toggleStaff(false);
    this.goalsOpen = open;
    this.goals.hidden = !open;
    this.overlay.classList.toggle("fb-on", open || this.boardOpen);
    this.overlay.querySelector(".pk-starbtn")?.setAttribute("aria-expanded", String(open));
    const zoo = this.zoo();
    if (open && zoo) this.renderGoals(zoo);
    if (open) this.ridePanel.hide();
    this.updateInset();
  }

  /** Header stars, the milestone toast, and the panel when it is open. Everything comes from the shared state. */
  private renderStars(zoo: ZooState): void {
    const rating = parkRating(zoo);
    if (!rating) return;
    const stars = rating.stars.stars;
    const html = `<span class="st-one">${fbIcon("star", 17)}</span>${starRow(stars, 15)}<b>${String(stars).replace(".", ",")}</b>`;
    if (this.starsTop.dataset.v !== html) {
      this.starsTop.dataset.v = html;
      this.starsTop.innerHTML = html;
      this.starsTop.parentElement?.setAttribute("aria-label", `Parkwertung ${String(stars).replace(".", ",")} von 5 Sternen, Ziele öffnen`);
    }
    const mask = (zoo.milestones ?? 0) & MILESTONE_MASK;
    if (this.seenMilestones !== null) {
      const fresh = MILESTONES.filter((entry) => (mask & entry.bit) !== 0 && (this.seenMilestones! & entry.bit) === 0);
      if (fresh.length > 0) {
        this.hooks.sound("goal");
        this.notice(`Ziel erreicht: ${fresh.map((entry) => `„${entry.title}“`).join(", ")} – Prämie ${euro.format(fresh.reduce((sum, entry) => sum + entry.reward, 0))} €`);
      }
    }
    this.seenMilestones = mask;
    if (this.goalsOpen) this.renderGoals(zoo, rating);
  }

  /** 0.194: compact overview strip (Wertung · Sauberkeit · Stimmung · Gewinn) and the aggregated guest thoughts. */
  private thoughtsBlock(zoo: ZooState, rating: NonNullable<ReturnType<typeof parkRating>>): string {
    const clean = rating.stars.parts.find((part) => part.key === "clean")?.value ?? 0;
    const mood = Math.round(zoo.satisfaction);
    const profit = Math.round(zoo.income * PER_DAY) - Math.round(zoo.cost * PER_DAY);
    const kpi = (label: string, value: string, tone = "") => `<div class="gl-kpi ${tone}"><small>${label}</small><b>${value}</b></div>`;
    const strip = `<div class="gl-kpis" aria-label="Park-Überblick">
        ${kpi("Wertung", `${rating.stars.score} / 100`)}
        ${kpi("Sauberkeit", `${clean}`, clean < 40 ? "bad" : clean >= 70 ? "good" : "")}
        ${kpi("Stimmung", `${mood} %`, mood < 40 && zoo.visitors > 0 ? "bad" : mood >= 70 ? "good" : "")}
        ${kpi("Gewinn / Tag", `${euro.format(profit)} €`, profit < 0 ? "bad" : "good")}
      </div>`;
    const report = parkFeedback(zoo);
    if (!report || report.visitors <= 0) return `${strip}<h4>Gäste-Gedanken</h4><p class="gl-none">Noch keine Gäste im Park – ihre Gedanken erscheinen hier, sobald Besucher kommen.</p>`;
    const attr = (value: string) => value.replace(/"/g, "&quot;");
    const lines = guestThoughtLines(report, 6);
    const items = lines.map((line) => {
      const go = line.target
        ? ` data-act="fb-go" data-kind="${line.target.kind}" data-tile="${line.target.tile}"${line.target.id !== undefined ? ` data-id="${line.target.id}"` : ""} data-label="${attr(line.target.label)}" title="${attr(line.target.label)} zeigen"`
        : " disabled";
      return `<li class="${line.category}"><button type="button" class="gl-th"${go}><span class="gl-th-ic">${fbIcon(line.icon, 20)}</span><span class="gl-th-t">„${line.text}“<small>${FB_CATEGORY_NAME[line.category]}</small></span><i class="gl-th-n" title="${line.count} Besucher">${line.count}</i></button></li>`;
    }).join("");
    return `${strip}<h4>Gäste-Gedanken <small>${report.visitors} Besucher</small></h4>
      <ul class="gl-thoughts">${items || `<li class="gl-none">Gerade keine besonderen Gedanken.</li>`}</ul>`;
  }

  private renderGoals(zoo: ZooState, known?: NonNullable<ReturnType<typeof parkRating>>): void {
    const rating = known ?? parkRating(zoo);
    if (!rating) return;
    const mask = (zoo.milestones ?? 0) & MILESTONE_MASK;
    const stars = String(rating.stars.stars).replace(".", ",");
    const parts = rating.stars.parts.map((part) => `
      <li title="${part.tip}"><span class="gl-n">${part.name}</span><span class="gl-bar"><i style="width:${part.value}%"></i></span><b>${part.value}</b></li>`).join("");
    const weak = [...rating.stars.parts].sort((a, b) => (100 - b.value) * b.weight - (100 - a.value) * a.weight)[0];
    const goals = MILESTONES.map((entry) => {
      const done = (mask & entry.bit) !== 0;
      const progress = entry.progress(rating.input, rating.stars);
      return `<li class="gl-goal${done ? " done" : ""}">
        <span class="gl-check" aria-hidden="true">${done ? "✓" : ""}</span>
        <span class="gl-t"><b>${entry.title}</b><small>${entry.text}</small>${done ? "" : `<span class="gl-bar"><i style="width:${Math.round(progress.ratio * 100)}%"></i></span><em>${progress.label}</em>`}</span>
        <span class="gl-r">${done ? "erledigt" : `+ ${euro.format(entry.reward)} €`}</span>
      </li>`;
    }).join("");
    const html = `
      <div class="fb-head"><h3>${fbIcon("star", 20)} Parkwertung</h3><button type="button" class="fb-x" data-act="goals" aria-label="Schließen">×</button></div>
      <div class="fb-body gl-body">
        <div class="gl-score"><span class="gl-big">${starRow(rating.stars.stars, 30)}</span><b>${stars} von 5</b><small>Wertung ${rating.stars.score} / 100</small></div>
        ${this.thoughtsBlock(zoo, rating)}
        <ul class="gl-parts">${parts}</ul>
        <p class="gl-tip">Am meisten fehlt: <b>${weak.name}</b>. ${weak.tip}</p>
        <h4>Ziele und Prämien</h4>
        <ul class="gl-goals">${goals}</ul>
      </div>`;
    if (this.goals.dataset.v !== html) {
      const body = this.goals.querySelector<HTMLElement>(".fb-body");
      const top = body?.scrollTop ?? 0;
      this.goals.dataset.v = html;
      this.goals.innerHTML = html;
      const next = this.goals.querySelector<HTMLElement>(".fb-body");
      if (next) next.scrollTop = top;
    }
  }


  private toggleStaff(open: boolean): void {
    if (open && this.statsOpen) this.toggleStats(false);
    if (open && this.boardOpen) this.toggleBoard(false);
    if (open && this.goalsOpen) this.toggleGoals(false);
    const zoo = this.zoo();
    if (open && zoo) {
      this.ridePanel.hide();
      this.staffPanel.show(zoo, this.city?.funds ?? 0, this.city);
    } else {
      this.staffPanel.hide();
    }
    this.overlay.classList.toggle("staff-on", this.staffPanel.open);
    this.updateInset();
  }

  private locateStaff(role: StaffRole, name: string): void {
    const scene = this.scene;
    const zoo = this.zoo();
    if (!scene || !zoo) return;
    const tick = this.city?.tick ?? 0;
    const entry = listStaff(zoo, tick).find((row) => row.role === role && row.name === name);
    let x = 0;
    let z = 0;
    if (entry?.role === "janitor") {
      const spot = scene.staff.janitorSpots().find((row) => row.name === name);
      if (spot) { x = spot.x; z = spot.z; }
      else {
        const at = tileWorld(zoo.park?.entrance ?? 0);
        x = at.x; z = at.z;
      }
    } else if (entry?.tile !== undefined) {
      const at = tileWorld(entry.tile);
      x = at.x; z = at.z;
    }
    const compact = window.innerWidth < 700;
    scene.flyTo(x, z, Math.min(scene.distance, compact ? 24 : 20));
    this.ping?.el.remove();
    const el = document.createElement("div");
    el.className = "pk-ping";
    this.fx.append(el);
    this.ping = { el, x, z, until: performance.now() + 4200 };
    this.notice(entry?.training ? `${entry.label} ist in Schulung.` : (entry?.label ?? name));
    if (compact) this.toggleStaff(false);
  }

  // ------------------------------------------------------------ feedback board

  private toggleBoard(open: boolean): void {
    if (open && this.statsOpen) this.toggleStats(false);
    if (open && this.goalsOpen) this.toggleGoals(false);
    if (open && this.staffPanel.open) this.toggleStaff(false);
    if (!open) this.boardPick = null;
    this.boardOpen = open;
    this.board.hidden = !open;
    this.overlay.classList.toggle("fb-on", open);
    (this.overlay.querySelector(".pk-fbbtn") as HTMLElement).setAttribute("aria-expanded", String(open));
    const zoo = this.zoo();
    if (open && zoo) this.renderBoard(zoo);
    if (open) this.ridePanel.hide();
    this.updateInset();
  }

  /** The board: every line comes from `parkFeedback(zoo)`, i.e. from the shared park state. */
  private openFeedback(target: HTMLElement): void {
    const open = target.dataset.open;
    if (open === "comment" && target.dataset.id) this.boardPick = { open: "comment", id: target.dataset.id };
    else if (open === "topic" && target.dataset.topic && target.dataset.cat) this.boardPick = { open: "topic", topic: target.dataset.topic, category: target.dataset.cat as FbCategory };
    else return;
    const zoo = this.zoo();
    if (zoo) this.renderBoard(zoo);
    this.hooks.sound("click");
    const body = this.board.querySelector<HTMLElement>(".fb-body");
    if (body) body.scrollTop = 0;
  }

  private renderBoard(zoo: ZooState): void {
    const report = parkFeedback(zoo);
    if (!report) return;
    const total = report.counts.lob + report.counts.beschwerde + report.counts.wunsch;
    const filter = this.boardFilter;
    const tab = (id: FbCategory | "all", label: string, count: number) =>
      `<button type="button" class="fb-tab${filter === id ? " on" : ""}" data-act="fb-filter" data-cat="${id}" aria-pressed="${filter === id}">${id === "all" ? "" : fbCategoryIcon(id, 16)}<b>${label}</b><em>${count}</em></button>`;
    const attr = (value: string) => value.replace(/"/g, "&quot;");
    const go = (target: FbTarget) =>
      ` data-act="fb-go" data-kind="${target.kind}" data-tile="${target.tile}"${target.id !== undefined ? ` data-id="${target.id}"` : ""} data-label="${attr(target.label)}"`;
    const comments = report.comments.filter((entry) => filter === "all" || entry.category === filter);
    const topics = report.topics.filter((entry) => filter === "all" || entry.category === filter).slice(0, 6);
    const detail = this.boardPick ? feedbackDetail(zoo, this.boardPick) : null;
    if (this.boardPick && !detail) this.boardPick = null;
    const selectedComment = this.boardPick?.open === "comment" ? this.boardPick.id : null;
    const selectedTopic = this.boardPick?.open === "topic" ? `${this.boardPick.topic}:${this.boardPick.category}` : null;
    const detailHtml = detail ? `<section class="fb-detail ${detail.category}" aria-label="Eintrag im Detail">
        <header><small>${FB_CATEGORY_NAME[detail.category]}</small><b>${detail.title}</b></header>
        ${detail.name ? `<p class="fb-who">${detail.name}</p>` : ""}
        <p class="fb-quote">${detail.text}</p>
        <ul class="fb-facts">${detail.place ? `<li><b>Ort</b> ${detail.place}</li>` : `<li><b>Ort</b> Kein bestimmter Ort</li>`}${detail.count !== null ? `<li><b>Besucher</b> ${detail.count} äußern das</li>` : ""}${detail.facts.map((fact) => `<li>${fact}</li>`).join("")}</ul>
        <div class="fb-detail-act">
          ${detail.target ? `<button type="button" class="fb-go"${go(detail.target)}>${fbGoLabel(detail.target)}</button>` : ""}
          <button type="button" class="fb-back" data-act="fb-back">Zurück zur Liste</button>
        </div>
      </section>` : "";
    const body = report.visitors <= 0
      ? `<p class="fb-empty">Noch keine Besucher im Park – sobald welche kommen, hängen hier ihre Kommentare.</p>`
      : `${detailHtml}<section class="fb-top" aria-label="Top-Themen"><h4>Top-Themen</h4><ol>${topics.map((topic) => {
        const on = selectedTopic === `${topic.topic}:${topic.category}`;
        return `<li class="${topic.category}"><button type="button" class="${on ? "on" : ""}" data-act="fb-open" data-open="topic" data-topic="${attr(topic.topic)}" data-cat="${topic.category}" data-kind="${topic.target?.kind ?? ""}"><span class="fb-ic">${fbIcon(topic.icon, 20)}</span><span class="fb-t">${topic.title}</span><i class="fb-n" title="${topic.count} Besucher">${topic.count}</i></button></li>`;
      }).join("") || `<li class="fb-none">Nichts in dieser Kategorie.</li>`}</ol></section>
      <section class="fb-list" aria-label="Kommentare">${comments.map((entry) => {
        const on = selectedComment === entry.id;
        return `<article class="fb-c ${entry.category}${on ? " on" : ""}"><button type="button" class="fb-open" data-act="fb-open" data-open="comment" data-id="${attr(entry.id)}" data-kind="${entry.target?.kind ?? ""}"><span class="fb-av">${fbIcon(entry.icon, 28)}<span class="fb-badge">${fbCategoryIcon(entry.category, 14)}</span></span><div><header><b>${entry.name}</b><small>${FB_CATEGORY_NAME[entry.category]}</small></header><p>${entry.text}</p></div></button></article>`;
      }).join("") || `<p class="fb-empty">Keine Kommentare in dieser Kategorie.</p>`}</section>`;
    const html = `
      <header class="fb-head"><h3>${fbIcon("board", 20)} Feedback Board</h3><button type="button" class="fb-x" data-act="board" aria-label="Tafel schließen">×</button></header>
      <nav class="fb-tabs" aria-label="Kategorien">${tab("all", "Alle", total)}${FB_CATEGORIES.map((cat) => tab(cat, FB_CATEGORY_NAME[cat], report.counts[cat])).join("")}</nav>
      <div class="fb-body">${body}</div>`;
    // Keep the scroll position when the board refreshes while open.
    const scroll = this.board.querySelector<HTMLElement>(".fb-body")?.scrollTop ?? 0;
    const before = this.board.dataset.html;
    setHtml(this.board, html);
    if (before !== html) {
      const next = this.board.querySelector<HTMLElement>(".fb-body");
      if (next) next.scrollTop = scroll;
    }
  }

  /** Fly to what a comment is about; rides, stands and habitats open their panel. */
  private locate(target: FbTarget): void {
    const scene = this.scene;
    const zoo = this.zoo();
    if (!scene || !zoo || !Number.isFinite(target.tile)) return;
    const at = target.kind === "habitat" ? habitatWorld(target.tile) : tileWorld(target.tile);
    const compact = window.innerWidth < 700 || window.innerHeight <= 520;
    this.hooks.sound("click");
    scene.flyTo(at.x, at.z, Math.min(scene.distance, compact ? 24 : 20));
    this.ping?.el.remove();
    const el = document.createElement("div");
    el.className = "pk-ping";
    this.fx.append(el);
    this.ping = { el, x: at.x, z: at.z, until: performance.now() + 4200 };
    if (target.kind === "ride" && target.id !== undefined && zoo.coasters?.some((coaster) => coaster.id === target.id)) {
      this.toggleBoard(false);
      this.ridePanel.showCoaster(this.city!, target.id);
    } else if (target.kind === "ride" && target.id !== undefined && zoo.flats?.some((flat) => flat.id === target.id)) {
      this.toggleBoard(false);
      this.ridePanel.showFlat(this.city!, target.id);
    } else if (target.kind === "stand") {
      this.toggleBoard(false);
      this.ridePanel.showStand(this.city!, target.tile);
    } else if (target.kind === "habitat" && zoo.habitats.some((habitat) => habitat.cell === target.tile)) {
      this.toggleBoard(false);
      this.ridePanel.hide();
      this.hooks.habitat(target.tile);
    } else {
      if (compact) this.toggleBoard(false);
      this.notice(target.label);
    }
  }

  private placePing(): void {
    const ping = this.ping;
    const scene = this.scene;
    if (!ping || !scene) return;
    if (performance.now() > ping.until) {
      ping.el.remove();
      this.ping = null;
      return;
    }
    const p = scene.project(ping.x, 0.3, ping.z);
    ping.el.hidden = p.behind;
    ping.el.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px) translate(-50%, -50%)`;
  }

  private renderBuild(): void {
    // 0.138.1: same structure as the city build menu — tile strip, info/action line, icon tabs (active one with label).
    const known = new Set<string>(TABS.flatMap((entry) => entry.items as string[]));
    const recent = this.recentTools.filter((tool) => typeof tool === "string" && (known.has(tool) || (tool.startsWith("bp:") && !!blueprintById(tool.slice(3)))));
    // 0.163: no "Zuletzt gebaut" tab in the park build menu.
    const isRecent = false;
    void recent;
    const tab = TABS.find((entry) => entry.id === this.tab) ?? TABS[0];
    const sub = tab.subs ? (tab.subs.find((entry) => entry.id === this.subTab) ?? tab.subs[0]) : null;
    const funds = this.city?.funds ?? 0;
    const steel = this.city?.steel ?? 0;
    const tabBtn = (id: string, icon: string, label: string, on: boolean, act = "tab") =>
      `<button type="button" class="pk-tab${on ? " open" : ""}" data-act="${act}" data-tab="${id}" aria-pressed="${on}" aria-label="${label}" title="${label}"><span>${icon}</span><b>${label}</b></button>`;
    const tabs = [
      ...TABS.map((entry) => tabBtn(entry.id, parkDockIcon(entry.icon), entry.label, !isRecent && entry.id === tab.id)),
    ].join("");
    // Drehen / Abriss sit in the info line (always one tap away, the tab row stays short on phones).
    const tools = `<button type="button" class="pk-act pk-icon${this.movePick ? " on" : ""}" data-act="move-tool" aria-pressed="${this.movePick}" aria-label="Verschieben" title="Verschieben – Stand, Bank, Deko oder Fahrgeschäft antippen, neuen Platz wählen, bestätigen. Kostenlos.">⇄</button><button type="button" class="pk-act pk-icon${this.tool === "rotate" ? " on" : ""}" data-act="rotate-tool" aria-pressed="${this.tool === "rotate"}" aria-label="Gebautes drehen" title="Gebautes drehen: Stand, Bank, Toilette oder Fahrgeschäft antippen (je 90°)">↻</button><button type="button" class="pk-act pk-icon${this.tool === "clear" ? " on" : ""}" data-act="clear" aria-pressed="${this.tool === "clear"}" aria-label="Abriss" title="Abreißen (antippen oder Fläche ziehen)">${toolIcon("clear")}</button>`;
    const zooNow = this.zoo();
    const tile = (kind: PkItem) => {
      const cost = costOf(kind);
      if (kind === "janitor") {
        const n = zooNow?.janitors ?? 0;
        const action = this.city ? hireAction(this.city, "janitor", n, JANITOR.max) : null;
        const poor = !action || !action.enabled;
        const title = action?.title ?? "Hausmeister fegen den Müll von den Wegen.";
        const small = (action?.label ?? `${n}/${JANITOR.max}`).replace("Hausmeister ", "");
        return `<button type="button" class="pk-item${poor ? " poor" : ""}" data-act="janitor" title="${title} ${euro.format(Math.round(JANITOR.upkeep * PER_DAY))} € Unterhalt pro Tag.">${cardImage("janitor")}<b>Hausmeister</b><small>${small}</small></button>`;
      }
      if (kind === "mechanic") {
        const n = zooNow?.mechanics?.length ?? 0;
        const full = n >= MECH.max;
        const poor = full || funds < MECH.cost;
        const title = full ? `Mehr als ${MECH.max} Mechaniker braucht der Park nicht.` : "Mechaniker laufen zu defekten Fahrgeschäften und reparieren sie, auch bei der Wartung.";
        const small = full ? `voll · ${n}/${MECH.max}` : funds < MECH.cost ? "Zu wenig Geld" : `${euro.format(MECH.cost)} € · ${n}/${MECH.max}`;
        return `<button type="button" class="pk-item${poor ? " poor" : ""}" data-act="mechanic" title="${title} ${euro.format(Math.round(MECH.upkeep * PER_DAY))} € Unterhalt pro Tag.">${cardImage("mechanic")}<b>Mechaniker</b><small>${small}</small></button>`;
      }
      if (kind === "act:artist" || kind === "act:mascot") {
        const role = kind.slice(4) as "artist" | "mascot";
        const n = zooNow?.acts?.length ?? 0;
        const action = this.city ? hireAction(this.city, role, n, 8) : null;
        const on = this.tool === kind;
        const poor = !on && (!action || !action.enabled);
        const title = action?.title ?? `${ACT_INFO[role].name}: macht gute Laune in der Nähe.`;
        return `<button type="button" class="pk-item${on ? " on" : ""}${poor ? " poor" : ""}" data-act="staff-act" data-kind="${role}" title="${title} ${euro.format(Math.round(ACT_INFO[role].upkeep * PER_DAY))} € Unterhalt pro Tag.">${cardImage(kind)}<b>${nameOf(kind)}</b><small>${(action?.label ?? "").replace(`${nameOf(kind)} `, "")}</small></button>`;
      }
      const isTrackRide = kind === "coaster" || kind === "rafting" || kind === "pitbike";
      const blurb = kind === "pitbike"
        ? "85-ccm-Motocross-Strecke selbst bauen (Anlieger, Step-Up, Double, Tabletop, Whoops) & selbst fahren!"
        : kind === "rafting"
          ? "Wildwasser-Rinne mit runden Booten, Abfahrten, steilen Kurven und Spritz-Effekt (keine Loopings)."
          : kind === "coaster"
            ? COASTER_BLURB
            : isFlat(kind)
              ? FLAT_INFO[flatKindOf(kind)!].blurb
              : isHabitat(kind)
                ? HABITAT_INFO[kind].blurb
                : PARK_INFO[kind as ParkObject].blurb;
      const needSteel = kind === "coaster" || kind === "rafting" ? STATION_STEEL : 0;
      const noMoney = funds < cost;
      const noSteel = steel < needSteel;
      const price = needSteel > 0
        ? `${euro.format(cost)} € · ${needSteel} Stahl`
        : `${euro.format(cost)} €${kind === "path" ? " / Feld" : ""}`;
      // Disabled tiles say why instead of only greying out.
      const why = noMoney ? "Zu wenig Geld" : noSteel ? `Stahl ${steel}/${needSteel}` : "";
      const whyTitle = noSteel && !noMoney ? ` (Stahl fehlt: ${steel} von ${needSteel}. Stahl kommt aus der Stadt: Bergwerk mit Arbeitern, Erz im Ofen schmelzen.)` : why ? ` (${why}: ${price})` : "";
      const customBadge = isTrackRide ? '<i class="pk-plus-badge" aria-hidden="true">+</i>' : "";
      return `<button type="button" class="pk-item${isTrackRide ? " pk-custom-ride" : ""}${this.tool === kind ? " on" : ""}${why ? " poor" : ""}" data-act="tool" data-tool="${kind}" title="${blurb}${whyTitle}">${cardImage(kind)}${customBadge}<b>${nameOf(kind)}</b><small${why ? ' class="why"' : ""}>${why || price}</small></button>`;
    };
    let tiles: string;
    if (isRecent) {
      tiles = recent.map((tool) => (typeof tool === "string" && tool.startsWith("bp:") ? (() => { const bp = blueprintById(tool.slice(3)); return bp ? this.blueprintCard(bp, funds, steel) : ""; })() : tile(tool as PkItem))).join("");
    } else {
      const list = sub ? sub.items : tab.items;
      tiles = list.map(tile).join("") + (sub?.blueprints ? BLUEPRINTS.map((bp) => this.blueprintCard(bp, funds, steel)).join("") + PITBIKE_BLUEPRINTS.map((pb) => this.pitbikeBlueprintCard(pb, funds)).join("") : "");
    }
    const subs = !isRecent && tab.subs
      ? `<div class="pk-subs" role="tablist">${tab.subs.map((entry) => `<button type="button" class="pk-sub${entry.id === sub?.id ? " on" : ""}" data-act="sub" data-sub="${entry.id}" role="tab" aria-selected="${entry.id === sub?.id}">${entry.label}</button>`).join("")}</div>`
      : "";
    // Info line: with a tool in hand a compact action bar (Drehen, breiter Weg, Abbrechen), otherwise the category blurb.
    const bp = bpOf(this.tool);
    const pbBp = pbBpOf(this.tool);
    const building = this.tool !== null || this.movePick;
    let info: string;
    if (building) {
      const name = this.movePick ? "Verschieben" : this.tool === "clear" ? "Abriss" : this.tool === "rotate" ? "Drehen" : bp ? bp.name : pbBp ? pbBp.name : nameOf(this.tool as PkItem);
      const rot = bp
        ? `<button type="button" class="pk-act" data-act="rot" title="Vorlage drehen (R)">↻ <b>${DIR_NAMES[this.stationDir]}</b></button>`
        : pbBp
          ? `<button type="button" class="pk-act" data-act="rot" title="Vorlage drehen (R)">↻ <b>${ROT_NAMES[this.buildRot ?? 0]}</b></button>`
        : this.rotatesTool()
          ? `<button type="button" class="pk-act" data-act="rot" title="Vor dem Bauen um 90° drehen (R). Ohne Drehen schaut es zum Weg.">↻ <b>${this.buildRot === null ? "zum Weg" : ROT_NAMES[this.buildRot]}</b></button>`
          : "";
      const wide = this.tool === "path"
        ? `<button type="button" class="pk-act${this.wide ? " on" : ""}" data-act="wide" aria-pressed="${this.wide}" title="Breiter Weg: zwei Felder breit">${toolIcon("wide")} <b>${this.wide ? "2 Felder" : "1 Feld"}</b></button>`
        : "";
      const fpPlace = this.walk.active && this.tool && this.tool !== "rotate" && this.hover >= 0
        ? `<button type="button" class="pk-act pk-fp-place" data-act="fp-place" title="An der Vorschau platzieren"><b>Platzieren</b></button>`
        : "";
      const infoIc = this.movePick ? "⇄" : this.tool === "rotate" ? "↻" : bp || pbBp ? "▣" : toolIcon(this.tool as PkItem);
      info = `<div class="pk-info pk-acting"><span class="pk-info-ic">${infoIc}</span><b class="pk-info-name">${name}</b>${rot}${wide}${fpPlace}<button type="button" class="pk-act pk-cancel" data-act="select" title="Baumodus beenden (Esc)">✕ <b>Beenden</b></button></div>`;
    } else {
      const title = isRecent ? "Zuletzt gebaut" : sub ? sub.label : tab.label;
      const text = isRecent ? "Deine letzten Bauteile zum schnellen Weiterbauen." : this.tool === "clear" ? "Abriss: antippen oder über eine Fläche ziehen. Esc beendet." : this.tool === "rotate" ? "Drehen: Stand, Bank, Toilette oder Fahrgeschäft antippen (je 90°)." : tab.blurb;
      info = `<div class="pk-info"><b class="pk-info-name">${title}</b><span class="pk-info-text">${text}</span>${tools}<button type="button" class="pk-act pk-fold" data-act="fold" aria-expanded="${!this.folded}" title="${this.folded ? "Baumenü aufklappen" : "Baumenü einklappen"}">${this.folded ? "▴" : "▾"}</button></div>`;
    }
    this.build.classList.toggle("folded", this.folded && !(building && !this.walk.active));
    // Re-rendering (funds change what is affordable) must not throw the scroll position away.
    const saved = ["pk-items", "pk-tabs"].map((name) => {
      const el = this.build.querySelector<HTMLElement>(`.${name}`);
      return { name, left: el?.scrollLeft ?? 0, top: el?.scrollTop ?? 0 };
    });
    const before = this.build.dataset.html;
    setHtml(this.build, `<div class="pk-tabs">${tabs}</div><div class="pk-tray">${subs}<div class="pk-items">${tiles}</div>${info}</div>`);
    if (before !== this.build.dataset.html) {
      for (const { name, left, top } of saved) {
        const el = this.build.querySelector<HTMLElement>(`.${name}`);
        if (el) {
          el.scrollLeft = left;
          el.scrollTop = top;
        }
      }
    }
    requestAnimationFrame(() => this.updateInset());
  }

  /** 0.203: Launch self-drive 85cc Pitbike on a closed Erlebnispark Pitbike-Strecke (3P & 1P, Whips & Backflips). */
  startPitbikeDrive(trackId: number): void {
    const scene = this.scene;
    const track = this.city?.progress?.zoo?.pitbikes?.find((t) => t.id === trackId);
    if (!scene || !track) return;
    const lay = pitbikeLayout(track);
    if (!lay.closed || lay.samples.length < 4) return;
    if (this.walk.active) this.walk.exit();
    this.pitbikePanel.hide();
    this.ridePanel.hide();
    this.guestPanel.hide();
    const s0 = lay.samples[1] ?? lay.samples[0]!;
    const startYaw = Math.atan2(s0.tx, s0.tz);
    const parkHalf = (PARK_SIZE * PARK_TILE) / 2 - 2;
    scene.pitbikes.playerTrackId = track.id;
    scene.externalCamera = true;
    this.pitbikeRide.start(
      {
        scene: scene.getScene(),
        camera: scene.getCamera(),
        label: track.name,
        accentColor: track.color,
        trackLayout: lay,
        riderConfig: this.hooks.ownAvatar?.(),
        groundAt: (x, z, heading) => {
          // Find nearest sample on the dirt track spline for jump height & ramp launch!
          let bestDist2 = Infinity;
          let best = lay.samples[0]!;
          for (let i = 0; i < lay.samples.length; i += 1) {
            const p = lay.samples[i]!;
            const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
            if (d2 < bestDist2) {
              bestDist2 = d2;
              best = p;
            }
          }
          if (bestDist2 <= 2.3 * 2.3) {
            const fx = Math.sin(heading);
            const fz = Math.cos(heading);
            const dot = fx * best.tx + fz * best.tz;
            const slopePitch = Math.asin(Math.max(-0.55, Math.min(0.55, best.ty * (dot >= 0 ? 1 : -1))));
            return { y: best.y + 0.06, launch: dot > 0.2 ? best.launch : 0, slopePitch };
          }
          return { y: 0, launch: 0, slopePitch: 0 };
        },
        clampPos: (nx, nz) => {
          const x = Math.max(-parkHalf, Math.min(parkHalf, nx));
          const z = Math.max(-parkHalf, Math.min(parkHalf, nz));
          // The track itself is always free
          const solid = (px: number, pz: number): boolean => scene.solidAt(px, pz) && !lay.samples.some((p) => Math.hypot(p.x - px, p.z - pz) < 1.3);
          return glide(solid, this.pitbikeRide.active ? this.pitbikeRide.place : { x, z }, x, z);
        },
        viewBlocked: (x, y, z) => y < 5 && scene.solidAt(x, z, true),
        onExit: () => {
          scene.pitbikes.playerTrackId = -1;
          scene.externalCamera = false;
        },
      },
      s0.x,
      s0.z,
      startYaw,
      "3p",
    );
  }

  /** 0.203: Ready-made 85cc Pitbike track card in the "Vorgefertigt" tab. */
  private pitbikeBlueprintCard(bp: PitbikeBlueprint, funds: number): string {
    const cost = pitbikeBlueprintCost(bp);
    const stats = ratePitbike({ start: parkIndex(PARK_SIZE >> 1, PARK_SIZE >> 1), dir: 0, pieces: bp.pieces });
    const tool = `pb:${bp.id}`;
    const why = funds < cost ? "Zu wenig Geld" : "";
    const bar = (label: string, value: number, cls: string) => `<i class="bp-r ${cls}" title="${label} ${rate(value)}"><em style="width:${Math.round(Math.min(10, value) * 10)}%"></em></i>`;
    const ratings = `<span class="bp-rate">${bar("Aufregung", stats.excitement, "ex")}${bar("Intensität", stats.intensity, "in")}${bar("Übelkeit", stats.nausea, "na")}</span><span class="bp-num"><b class="ex"><i>S</i> ${rate(stats.excitement)}</b><b class="in"><i>I</i> ${rate(stats.intensity)}</b><b class="na"><i>Ü</i> ${rate(stats.nausea)}</b></span>`;
    return `<button type="button" class="pk-item pk-bp${this.tool === tool ? " on" : ""}${why ? " poor" : ""}" data-act="tool" data-tool="${tool}" title="${bp.blurb}"><span class="pk-bp-thumb pb-thumb">${toolIcon("pitbike", 28)}</span><b>${bp.name}</b>${ratings}<small${why ? ' class="why"' : ""}>${why || (euro.format(cost) + " €")}</small></button>`;
  }

  /** One ready-made coaster: drawn thumbnail, name, price and the three ratings. */
  private blueprintCard(bp: Blueprint, funds: number, steel: number): string {
    const cost = blueprintCost(bp);
    const needSteel = blueprintSteel(bp);
    const stats = blueprintStats(bp);
    const bar = (label: string, value: number, cls: string) => `<i class="bp-r ${cls}" title="${label} ${rate(value)}"><em style="width:${Math.round(Math.min(10, value) * 10)}%"></em></i>`;
    const ratings = stats
      ? `<span class="bp-rate">${bar("Aufregung", stats.excitement, "ex")}${bar("Intensität", stats.intensity, "in")}${bar("Übelkeit", stats.nausea, "na")}</span><span class="bp-num"><b class="ex"><i>S</i> ${rate(stats.excitement)}</b><b class="in"><i>I</i> ${rate(stats.intensity)}</b><b class="na"><i>Ü</i> ${rate(stats.nausea)}</b></span>`
      : "";
    const tool = `bp:${bp.id}`;
    const why = funds < cost ? "Zu wenig Geld" : steel < needSteel ? `Stahl ${steel}/${needSteel}` : "";
    const price = `${euro.format(cost)} € · ${needSteel} Stahl`;
    const metaLine = why ? `${euro.format(cost)} € · ${why}` : price;
    return `<button type="button" class="pk-item pk-bp${this.tool === tool ? " on" : ""}${why ? " poor" : ""}" data-act="tool" data-tool="${tool}" title="${bp.blurb}${why ? ` (${why}: ${price})` : ""}">${blueprintThumb(bp)}<b>${bp.name}</b><small${why ? ' class="why"' : ""}>${metaLine}</small>${ratings}</button>`;
  }

  private renderTop(zoo: ZooState): void {
    const perDay = Math.round(zoo.income * PER_DAY);
    const sat = Math.round(zoo.satisfaction);
    const name = this.overlay.querySelector("#pk-name") as HTMLElement;
    const text = `${zoo.habitats.length} Gehege · ${zoo.animals.filter((a) => a.cell >= 0).length} Tiere`;
    if (name.textContent !== text) name.textContent = text;
    const climate = viewClimate(this.city?.tick ?? 0);
    const climateTitle = `${climate.clock} · ${climate.weatherLabel} · ${climate.tempC} °C (wie in der Stadt)`;
    const wxKind = climate.isNight && climate.weather === "clear" ? "night" : climate.weather;
    setHtml(this.chips, [
      `<span class="zi-chip pk-climate" data-weather="${wxKind}" title="${climateTitle}"><i class="pk-wx" data-weather="${wxKind}" aria-hidden="true">${WEATHER_ICON.clear}${WEATHER_ICON.cloud}${WEATHER_ICON.rain}${WEATHER_ICON.night}</i><b>${climate.clock}</b><small><span class="pk-wx-label">${climate.weatherLabel} · </span>${climate.tempC} °C</small></span>`,
      `<span class="zi-chip" title="Besucher im Park">${PK_STAT_ICON.visitors}<b>${zoo.visitors}</b></span>`,
      `<span class="zi-chip${sat < 40 && zoo.visitors > 0 ? " bad" : ""}" title="Zufriedenheit">${PK_STAT_ICON.happy}<b>${sat} %</b></span>`,
      `<span class="zi-chip pk-perday" title="Einnahmen pro Spieltag (Eintritt + Stände)">${PK_STAT_ICON.day}<b>${euro.format(perDay)} €<small>/Tag</small></b></span>`,
      `<span class="zi-chip pk-funds" title="Stadtkasse: ${euro.format(Math.floor(this.city?.funds ?? 0))} €">${PK_STAT_ICON.funds}<b>${compactMoney(Math.floor(this.city?.funds ?? 0))} €</b></span>`,
    ].join(""));
  }

  private renderStats(zoo: ZooState): void {
    if (!zoo.park) return;
    const s = summarize(zoo.park, zoo.habitats, parkRides(zoo));
    const tickets = Math.round(Math.max(0, zoo.income - zoo.sales - (zoo.rideSales ?? 0)) * PER_DAY);
    const sales = Math.round(zoo.sales * PER_DAY);
    const climate = viewClimate(this.city?.tick ?? 0);
    const report = parkReport(zoo, this.city?.tick ?? 0, this.city ? seasonOf(this.city).id : undefined);
    const drinkSales = Math.round((report?.economy.stands.filter((stand) => stand.kind === "drink").reduce((sum, stand) => sum + stand.sales, 0) ?? 0) * PER_DAY);
    const cost = Math.round(zoo.cost * PER_DAY);
    const animals = zoo.animals.filter((a) => a.cell >= 0);
    const species = new Set(animals.map((a) => a.species)).size;
    const tips: string[] = [];
    const unreachable = zoo.habitats.length - s.habitats.length;
    if (zoo.habitats.length === 0) tips.push(s.rides.some((ride) => ride.state === "open") ? "Ein Gehege mit Tieren am Weg lockt noch mehr Besucher an." : "Besucher kommen für Tiere oder offene Fahrgeschäfte: Baue eins davon direkt an einen Weg.");
    if (unreachable > 0) tips.push(`${unreachable} Gehege ohne Weg – Besucher sehen es nicht.`);
    if (zoo.habitats.length > 0 && animals.length === 0) tips.push("Klicke ein Gehege an und nimm Tiere auf.");
    if (s.spots.food.length === 0) tips.push("Ein Essensstand am Weg bringt Geld und gute Laune.");
    if (s.spots.drink.length === 0) tips.push("Ein Getränkestand fehlt noch.");
    if (s.spots.toilet.length < Math.ceil(zoo.visitors / 60)) tips.push("Zu wenig Toiletten für so viele Besucher.");
    const dirty = litterShare(litterTotal(zoo), s.paths);
    if (dirty >= 0.15) tips.push(`Müll liegt auf den Wegen (${litterTotal(zoo)} Stück): mehr Mülleimer oder ein Hausmeister.`);
    else if (s.spots.bin.length === 0 && zoo.visitors > 30) tips.push("Ohne Mülleimer liegt Abfall herum.");
    if (s.spots.bench.length === 0) tips.push("Bänke zum Ausruhen machen Besucher zufriedener.");
    if (s.decor < 4) tips.push("Bäume und Blumen machen den Park schöner.");
    const row = (label: string, value: string, tone = "") => `<div class="${tone}"><dt>${label}</dt><dd>${value}</dd></div>`;
    const sat = Math.round(zoo.satisfaction);
    setHtml(this.stats, `
      <h3>Statistik</h3>
      <div class="zoo-bar ${sat < 40 ? "bad" : sat > 70 ? "good" : ""}"><span>Zufriedenheit</span><i><b style="width:${sat}%"></b></i><em>${sat}</em></div>
      <dl>
        ${row("🌤️ Wetter", `${climate.clock} · ${climate.weatherLabel} · ${climate.tempC} °C`)}
        ${s.spots.drink.length ? row("🥤 Getränke", `${euro.format(drinkSales)} € / Tag${climate.hot ? " · warm, mehr Durst" : ""}`) : ""}
        ${row("👥 Besucher jetzt", `${zoo.visitors}`)}
        ${row("🎟️ Eintritt", `${euro.format(tickets)} € / Tag`)}
        ${row("🍟 Stände", `${euro.format(sales)} € / Tag`)}
        ${zoo.coasters?.length ? row("🎢 Achterbahnen", `${euro.format(Math.round((zoo.rideSales ?? 0) * PER_DAY))} € / Tag`) : ""}
        ${row("🧾 Kosten (Futter, Pfleger, Personal)", `−${euro.format(cost)} € / Tag`)}
        ${row("💶 Gewinn", `${euro.format(Math.round(zoo.income * PER_DAY) - cost)} € / Tag`, Math.round(zoo.income * PER_DAY) - cost >= 0 ? "good" : "bad")}
        ${row("🦒 Gehege mit Weg", `${s.habitats.length} / ${zoo.habitats.length}`)}
        ${row("🐾 Tiere · Arten", `${animals.length} · ${species}`)}
        ${row("🍟🥤🧸 Stände", `${s.spots.food.length} · ${s.spots.drink.length} · ${s.spots.souvenir.length}`)}
        ${row("🚻 Toiletten", `${s.spots.toilet.length} (nötig ${Math.ceil(zoo.visitors / 60)})`)}
        ${row("🪑 Bänke · 🗑️ Mülleimer", `${s.spots.bench.length} · ${s.spots.bin.length}`)}
        ${row("🌳 Deko", `${s.decor}`)}
        ${row("Müll auf den Wegen", litterTotal(zoo) > 0 ? `${litterTotal(zoo)} Stück (${Math.round(dirty * 100)} %)` : "sauber", dirty >= 0.4 ? "bad" : "")}
        ${row("Personal", `${zoo.janitors ?? 0} Hausmeister · ${zoo.acts?.length ?? 0} Künstler/Maskottchen`)}
        ${row("🟫 Wege", `${s.paths} Felder`)}
      </dl>
      ${tips.length ? `<ul class="pk-tips">${tips.slice(0, 4).map((tip) => `<li>${tip}</li>`).join("")}</ul>` : `<p class="pk-tips ok">Alles da – die Besucher sind rundum versorgt.</p>`}`);
  }

  private renderHint(): void {
    const tool = this.tool;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let text = "Gehege anklicken für Tiere und Bau-Modus. Ziehen verschiebt, Mausrad zoomt, rechte Taste dreht.";
    if (coarse) text = "Gehege antippen für Tiere und Bau-Modus. Ziehen verschiebt, zwei Finger zoomen.";
    const build = this.hooks.build();
    const editing = this.ridePanel.editing;
    let bad = false;
    if (editing) {
      const edited = this.zoo()?.coasters?.find((entry) => entry.id === this.ridePanel.coaster);
      const why = edited && !coasterLayout(edited).closed ? this.ridePanel.pieceProblem(edited, this.ridePanel.piece) : "";
      bad = !!why && why !== "funds" && why !== "steel";
      if (edited && coasterLayout(edited).closed) text = "Rundkurs geschlossen. Mit „Fertig“ weiter zur Testfahrt.";
      else if (bad) text = `✗ ${PIECE_WHY[why] ?? "Passt hier nicht."}`;
      else if (why === "funds") text = "Zu wenig Geld für dieses Teil.";
      else if (why === "steel") text = "Zu wenig Stahl — Bergwerk bauen und Erz einschmelzen.";
      else text = coarse ? "Richtung und Neigung wählen, dann bauen. Grün = passt." : "Pfeile wählen die Richtung, Bild auf/ab die Neigung, Enter baut, Rück nimmt zurück.";
    }
    this.hint.classList.toggle("bad", bad);
    if (editing) {
      // text set above
    } else if (bpOf(tool)) {
      const bp = bpOf(tool)!;
      text = coarse ? `${bp.name}: antippen baut · grün = passt` : `${bp.name}: ganze Bahn anklicken (Station an einen Weg, Platz für die ganze Strecke). Grün = passt, rot = blockiert · R dreht. ${euro.format(blueprintCost(bp))} € · ${blueprintSteel(bp)} Stahl.`;
    } else if (tool === "coaster") text = `Achterbahn: Station (3 Felder) setzen${coarse ? "" : " · R dreht"} — Weg darf auch danach kommen. ${euro.format(STATION_COST)} € · ${STATION_STEEL} Stahl.`;
    else if (isFlat(tool)) {
      const info = FLAT_INFO[flatKindOf(tool)!];
      text = `${info.name}: 2 × 2 Felder, direkt an einen Weg setzen${coarse ? " (↻ dreht)" : " · R dreht"}. Danach Preis festlegen und öffnen — ohne Streckenbau. ${euro.format(info.cost)} €.`;
    }
    else if (build) text = build.tool === "remove" ? "Entfernen: Gegenstand im Gehege antippen." : build.tool ? `${ITEM_INFO[build.tool].name}: freies Feld im Gehege ${coarse ? "antippen" : "anklicken"}${coarse ? "." : " · R dreht · Esc beendet."}` : "Bau-Modus: Gegenstand im Panel wählen.";
    else if (isAct(tool)) text = `${ACT_INFO[tool.slice(4) as ActKind].name}: ${coarse ? "Wegfeld antippen" : "ein Wegfeld anklicken"}, am besten an einer Schlange oder am Stand. Wirkt im Umkreis von 4 Feldern. ${euro.format(ACT_INFO[tool.slice(4) as ActKind].cost)} €. Mit Abriss wieder entlassen.`;
    else if (tool === "rotate") text = `Drehen: Stand, Bank, Toilette, Mülleimer, Beet oder Fahrgeschäft ${coarse ? "antippen" : "anklicken"} – jedes Mal eine Vierteldrehung.`;
    else if (tool === "clear") text = "Abriss: tippen oder eine Fläche ziehen. Der Eingang bleibt stehen. Laternen einzeln antippen. Ein Künstler oder Maskottchen wird per Antippen entlassen.";
    else if (tool === "path") text = `Weg: ziehen legt eine Strecke (${PARK_INFO.path.cost} € pro Feld${this.wide ? ", zwei Felder breit" : ""}). Besucher laufen nur auf Wegen.`;
    else if (tool === "entrance") text = "Eingang: ein Feld am Rand des Parks wählen.";
    else if (isHabitat(tool)) text = `${HABITAT_INFO[tool].name}: 5 × 5 Felder, direkt an einen Weg setzen. ${euro.format(HABITAT_COST[tool])} €.`;
    else if (tool === "pitbike") text = `Pitbike-Strecke: Freies Grasfeld für das Start-Gate wählen, dann Anlieger, Step-Up, Double, Tabletop & Whoops ziehen. ${euro.format(PITBIKE_START_COST)} €.`;
    else if (pbBpOf(tool)) { const pb = pbBpOf(tool)!; text = `${pb.name}: Fertige 85-ccm-Motocross-Strecke platzieren (${coarse ? "↻ dreht" : "R dreht"}). ${euro.format(pitbikeBlueprintCost(pb))} €.`; }
    else if (tool && tool in PARK_INFO) text = `${PARK_INFO[tool as ParkObject].name}: ${PARK_INFO[tool as ParkObject].blurb}${ROTATABLE.includes(tool as ParkObject) ? (coarse ? " ↻ dreht." : " R dreht.") : ""} ${euro.format(PARK_INFO[tool as ParkObject].cost)} €.`;
    if (this.hint.textContent !== text) {
      this.hint.textContent = text;
      // The look-around hint fades after a few seconds; tool hints stay while the tool is active.
      this.hint.classList.remove("idle");
      if (!tool && !build && !editing) {
        void this.hint.offsetWidth;
        this.hint.classList.add("idle");
      }
    }
  }

  /**
   * 0.143: hiring feedback right where the new staff member starts — an expanding ring in the role
   * colour, a few brass sparks and a small Parkschild label, plus a short toast.
   */
  private hireFx(role: StaffItem, tile?: number): void {
    const info: Record<StaffItem, { name: string; color: string }> = {
      janitor: { name: "Hausmeister", color: "#f2c43a" },
      mechanic: { name: "Mechaniker", color: "#e8742a" },
      "act:artist": { name: "Straßenkünstler", color: "#d2503f" },
      "act:mascot": { name: "Maskottchen", color: "#b07a4a" },
    };
    const look = info[role];
    this.notice(look.name + " eingestellt");
    const scene = this.scene;
    const at = tile ?? this.zoo()?.park?.entrance ?? -1;
    if (!scene || at < 0) return;
    const w = tileWorld(at);
    const p = scene.project(w.x, 0.4, w.z);
    if (p.behind || p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight) return;
    const fx = document.createElement("div");
    fx.className = "pk-hirefx";
    fx.style.left = p.x.toFixed(0) + "px";
    fx.style.top = p.y.toFixed(0) + "px";
    fx.style.setProperty("--hire", look.color);
    let sparks = "";
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      sparks += '<i style="--dx:' + (Math.cos(a) * 46).toFixed(0) + "px;--dy:" + (Math.sin(a) * 30 - 26).toFixed(0) + "px;--d:" + (i * 25) + 'ms"></i>';
    }
    fx.innerHTML = '<span class="pk-hirefx-ring"></span><span class="pk-hirefx-ring two"></span>' + sparks + '<b>' + look.name + "</b>";
    this.fx.append(fx);
    window.setTimeout(() => fx.remove(), 1700);
  }

  notice(text: string): void {
    if (!this.scene) return;
    this.toast.textContent = text;
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast.hidden = true), 3800);
  }

  // ------------------------------------------------------------ e2e

  e2e() {
    return {
      isOpen: () => this.isOpen,
      holdState: (x: number, y: number) => {
        const tile = this.scene ? this.scene.pick(x, y).tile : -1;
        return {
          tool: this.tool,
          build: Boolean(this.hooks.build()),
          pending: Boolean(this.pending),
          editing: Boolean(this.ridePanel.editing),
          walk: this.walk.active,
          walkStart: this.walkStart.open,
          tile,
          movable: this.movableTile(tile),
          longMove: this.longMove,
        };
      },
      gateOpen: () => this.gateOpen,
      climate: () => (this.city ? viewClimate(this.city.tick) : null),
      enter: () => {
        this.open();
        return this.isOpen;
      },
      leave: () => this.close(),
      openHabitat: (anchor: number) => {
        this.ridePanel.hide();
        this.hooks.habitat(anchor);
      },
      setTool: (tool: ParkTool) => this.setTool(tool),
      blueprintFit: (id: string, tile: number) => {
        const bp = blueprintById(id);
        return bp ? this.blueprintFit(bp, tile) : null;
      },
      stationDir: () => this.stationDir,
      setStationDir: (dir: number) => {
        this.stationDir = ((dir % 4) + 4) % 4;
        this.preview();
      },
      setTab: (tab: string) => {
        this.tab = tab;
        this.renderBuild();
      },
      toggleStats: (open: boolean) => this.toggleStats(open),
      tileScreen: (tile: number) => {
        if (!this.scene) return null;
        const at = tileWorld(tile);
        const p = this.scene.project(at.x, 0, at.z);
        return { x: p.x, y: p.y };
      },
      habitatScreen: (anchor: number) => {
        if (!this.scene) return null;
        const at = habitatWorld(anchor);
        const p = this.scene.project(at.x, 0.3, at.z);
        return { x: p.x, y: p.y };
      },
      lookAt: (tile: number, distance?: number, azimuth?: number) => {
        if (!this.scene) return;
        const at = tileWorld(tile);
        this.scene.lookAt(at.x, at.z, distance);
        if (azimuth !== undefined) this.scene.azimuth = azimuth;
      },
      lookAtWorld: (x: number, z: number, distance?: number, azimuth?: number) => {
        if (!this.scene) return;
        this.scene.lookAt(x, z, distance);
        if (azimuth !== undefined) this.scene.azimuth = azimuth;
      },
      /** 0 = straight down. Pass null to return to the usual RTS polar. */
      setPolar: (angle: number | null) => {
        if (this.scene) this.scene.polarOverride = angle;
      },
      cameraUp: () => this.scene?.cameraUp() ?? null,
      spotScreen: (x: number, y: number) => {
        const build = this.hooks.build();
        return build && this.scene ? this.scene.spotScreen(build.cell, x, y) : null;
      },
      animalScreen: (id: number) => this.scene?.animalScreen(id) ?? null,
      bursts: () => this.scene?.burstCount() ?? 0,
      balloons: () => this.scene?.balloonStats() ?? null,
      flying: () => this.scene?.flying ?? false,
      camera: () => (this.scene ? { x: this.scene.target.x, z: this.scene.target.z, y: this.scene.target.y, distance: this.scene.distance, azimuth: this.scene.azimuth, polar: this.scene.polarAngle } : null),
      dimOn: () => !this.dim.hidden,
      ride: () => ({ open: this.ridePanel.open, coaster: this.ridePanel.coaster, stand: this.ridePanel.stand, editing: this.ridePanel.editing, piece: this.ridePanel.piece, gate: this.ridePanel.gate }),
      crowdEntry: () => (this.scene?.crowd as unknown as { entry?: unknown })?.entry ?? null,
      crowdClear: () => { const c = this.scene?.crowd as unknown as { walkers: unknown[] } | undefined; if (c) c.walkers.length = 0; },
      /** 0.138 (Test): Kacheln der Bänke, auf denen gerade jemand sitzt (Blickrichtung prüfen). */
      crowdSitting: () => ((this.scene?.crowd as unknown as { walkers: { state: string; goals: { target: number }[] }[] } | undefined)?.walkers ?? []).filter((w) => w.state === "sit").map((w) => w.goals[0]?.target ?? -1),
      crowdQueue: (id: number) => this.scene?.crowd.queueLength(id) ?? 0,
      crowdRiding: (id: number) => this.scene?.crowd.riding(id) ?? 0,
      crowdStates: () => { const out: Record<string, number> = {}; for (const w of this.scene?.crowd.walkers ?? []) out[w.state] = (out[w.state] ?? 0) + 1; return out; },
      riding: () => this.scene?.ridingId ?? -1,
      rideKmh: () => this.scene?.speedKmh ?? 0,
      startRide: (id: number) => this.startRide(id),
      cameraPose: () => this.scene?.cameraPose() ?? null,
      rideCam: () => this.scene?.rideCamState() ?? null,
      setRideCam: (index: number) => { this.scene?.setRideCam(index); this.showRideCam(); },
      cycleRideCam: () => this.cycleRideCam(),
      rideCamLabel: () => this.rideCamBtn.querySelector("#rc-name")?.textContent ?? "",
      stopRide: () => this.stopRide(),
      trainPiece: (id: number) => this.scene?.coasters.trainPiece(id) ?? null,
      trainS: (id: number) => this.scene?.coasters.trainS(id) ?? -1,
      trainAt: (id: number) => this.scene?.coasters.trainAt(id),
      showCoaster: (id: number, edit = false) => this.city && this.ridePanel.showCoaster(this.city, id, edit),
      showFlat: (id: number) => this.city && this.ridePanel.showFlat(this.city, id),
      flats: () => this.zoo()?.flats ?? [],
      showGate: () => this.city && this.ridePanel.showGate(this.city),
      wide: () => this.wide,
      board: () => ({ open: this.boardOpen, filter: this.boardFilter, pick: this.boardPick, detail: this.zoo() && this.boardPick ? feedbackDetail(this.zoo()!, this.boardPick) : null }),
      handsUp: () => this.hands.state(),
      handsPress: () => this.hands.press(),
      toggleGoals: (open: boolean) => this.toggleGoals(open),
      goalsOpen: () => this.goalsOpen,
      staff: () => (this.scene ? { litter: this.scene.staff.litterCount(), janitors: this.scene.staff.janitorSpots(), posts: this.scene.staff.posts.length, acts: this.scene.staff.actSpots(), labels: this.scene.staff.labels() } : null),
      staffList: () => ({
        open: this.staffPanel.open,
        selected: this.staffPanel.selected,
        crew: this.zoo() ? listStaff(this.zoo()!, this.city?.tick ?? 0) : [],
        reserve: this.city ? reserveByRole(this.city) : null,
        tourism: this.city?.progress?.tourism ?? null,
      }),
      toggleStaff: (open: boolean) => this.toggleStaff(open),
      staffPick: (role: StaffRole, name: string) => this.staffPanel.select(role, name),
      boardAt: () => this.scene?.boardAt ?? null,
      walkEnter: () => this.startWalk(),
      walkExit: () => this.walk.exit(),
      /** Teleport the walker to a park tile (tests, screenshots). */
      walkAt: (tx: number, ty: number, yaw = 0, pitch = -0.06) => {
        const at = tileWorld(parkIndex(tx, ty));
        this.walk.x = at.x;
        this.walk.z = at.z;
        this.walk.yaw = yaw;
        this.walk.pitch = pitch;
        this.scene?.setWalkPose(at.x, this.walk.y, at.z, yaw, pitch);
      },
      walkState: () => {
        const grid = this.scene?.walkGrid;
        const tx = Math.floor((this.walk.x + PARK_HALF_WORLD) / PARK_TILE);
        const ty = Math.floor((this.walk.z + PARK_HALF_WORLD) / PARK_TILE);
        const tile = ty * PARK_SIZE + tx;
        const inPark = !!grid && tx >= 0 && ty >= 0 && tx < PARK_SIZE && ty < PARK_SIZE;
        return { active: this.walk.active, x: this.walk.x, z: this.walk.z, y: this.walk.y, yaw: this.walk.yaw, pitch: this.walk.pitch, locked: this.walk.pointerLocked, blocked: !!grid && parkBlocked(grid.grid, grid.posts, this.walk.x, this.walk.z), walking: this.scene?.isWalking ?? false, tile: inPark ? tile : -1, code: inPark ? grid!.grid[tile] : -1 };
      },
      walkPickCenter: () => {
        const canvas = this.overlay.querySelector("#park-canvas") as HTMLCanvasElement;
        const rect = canvas.getBoundingClientRect();
        return this.walkPick(rect.left + rect.width / 2, rect.top + rect.height / 2);
      },
      toggleBoard: (open: boolean) => this.toggleBoard(open),
      showStand: (tile: number) => this.city && this.ridePanel.showStand(this.city, tile),
      hidePanel: () => this.ridePanel.hide(),
      cameraFov: () => this.scene?.camera.fov ?? 0,
      tileUnder: (x: number, y: number) => this.scene?.pick(x, y).tile ?? -1,
      crowdRides: () => ((this.scene?.crowd as unknown as { summary?: { rides: { id: number; state: string; excitement: number; access: number[] }[] } })?.summary?.rides ?? []).map((r) => ({ id: r.id, state: r.state, e: r.excitement, access: r.access.length })),
      stats: () => (this.scene ? { ...this.scene.stats(), ...this.counters, zoo: this.scene.zoo.stats() } : null),
      walkers: () => this.scene?.crowd.walkers.filter((w) => w.state !== "gone").map((w) => ({ id: w.id, x: w.x, y: w.y, state: w.state })) ?? [],
    };
  }
}

/** Convex hull (monotone chain) of screen points, counter-clockwise. */
function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: { x: number; y: number }[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: { x: number; y: number }[] = [];
  for (const p of sorted.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Plain helper for tests: species names of a habitat. */
export function habitatSpecies(zoo: ZooState, cell: number): string[] {
  return animalsIn(zoo, cell).map((animal) => speciesInfo(animal.species)?.name ?? animal.species);
}
