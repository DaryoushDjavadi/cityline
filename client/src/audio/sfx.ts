/**
 * Audio façade. The synth engine (music, city ambience, effects) is code-split and
 * only loaded after the first user gesture and only if sound is not muted.
 */
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from "./settings.ts";

export type Cue =
  | "place" | "reject" | "goal" | "win" | "lose" | "click" | "demolish" | "cash"
  | "event" | "achievement" | "rank" | "horn" | "plane" | "toggle"
  /** 0.137: a car that found no parking spot honks (short double beep). */
  | "honk"
  /** 0.174: Wasserrafting splashdown after a drop. */
  | "splash"
  /** Camera: two short clicks. */
  | "shutter"
  /** 0.177: Park-Prügelei punch, heavy punch, block, dodge whoosh & boxing bell. */
  | "punch" | "heavyPunch" | "block" | "whoosh" | "bell"
  /** 0.183: Hot-air balloon burner flame & parachute canopy snap. */
  | "burner" | "chute"
  /** 0.185: Underwater sea monster rumble, harpoon impact, attack bite & retreat. */
  | "monsterRumble" | "monsterHit" | "monsterBite" | "monsterFlee"
  /** 0.186: Underground mine pickaxe clink, heavy player strike & ore yield chime. */
  | "pickaxe" | "pickaxeHeavy" | "mineYield"
  /** 0.188: Parachute landing thud, underwater harpoon shot & tactile upgrade confirmation. */
  | "land" | "harpoon" | "upgrade"
  /** Hunting: rifle and shotgun. */
  | "gunshot" | "gunshotWide"
  /** Skateboard: tail on the ground, four wheels coming down. */
  | "skatePop" | "skateLand"
  /** 0.192: Walkable underground mine fuse hiss, dynamite rock blast, vein discovery chime & stone footstep. */
  | "mineFuse" | "mineBlast" | "mineDiscover" | "mineStep"
  /** Sonar of the research boat: the long ping and the short answer of a find. */
  | "sonarPing" | "sonarBlip"
  /** Rocket of a signal bursting in the sky. */
  | "firework"
  | "thunder"
  | "thunderFar";

/** Small sounds with a loudness and a side, see foley.ts. */
export type Sound =
  | "buildWood" | "buildBrick" | "buildMetal" | "buildRoad" | "buildGreen" | "buildWater" | "buildPipe" | "buildBig"
  | "stepStreet" | "stepGrass" | "stepSand" | "stepSnow" | "stepWood" | "stepWater" | "landSnow"
  | "dolphin" | "whale" | "manatee" | "cow" | "rooster" | "dog" | "owl"
  | "whistle" | "wave" | "townBell" | "liftMast" | "horn" | "bikeBell" | "siren" | "squirt"
  | "meow" | "piano" | "record" | "bell"
  | "tap" | "tab" | "open" | "close";

/** Sounds that go on as long as they are asked for every frame. */
export type LoopSound = "rollStreet" | "rollWood" | "rollRough" | "grindMetal" | "grindStone" | "grindWood" | "lift" | "jetski" | "flutter" | "water" | "spray" | "motorCar" | "motorSled" | "screech";

/** 0.188: Active 3D special mode for smooth ambience crossfades and room/underwater acoustics. */
export type AudioMode = "normal" | "plane" | "balloon" | "dive" | "mine";

/** 0.137: coaster sound input (see CoasterLayer.soundSample); speed = game speed (0 = paused → silent). */
export interface RideAudio {
  kmh: number;
  lift: boolean;
  braking: boolean;
  drop: number;
  curve: number;
  near: number;
  onRide: boolean;
  speed: number;
}

/** 0.184: continuous player-flown airplane engine sound (null when not flying). */
/** 0.203: snappy 85cc 2-stroke pitbike engine audio (null when not riding). */
export interface ExcavatorAudio {
  throttle: number;
  hydraulic: number;
}

/** 0.206: wakeboard towboat outboard hum + dynamic water carving/spray swoosh. */
export interface WakeboardAudio {
  speed: number;
  carve: number;
  airborne: boolean;
}

/** 0.210: coastal ocean surf ambience + wave crash rumble + water carve hiss. */
export interface SurfAudio {
  speed: number;
  carve: number;
  waveEnergy: number;
  paddling: boolean;
}

/** 0.207: snowboard alpine wind + snow carving edge swoosh + rail/box grind scrape. */
export interface SnowboardAudio {
  speed: number;
  carve: number;
  airborne: boolean;
  grinding: boolean;
  snowDepth: number;
}

export interface PitbikeAudio {
  throttle: number;
  speed: number;
  airborne: boolean;
  whip: number;
}

export interface PlaneAudio {
  throttle: number;
  speed: number;
  jet: boolean;
  /** 0.188: Cockpit view softens high frequencies into a warm cabin hum. */
  cockpit?: boolean;
  /** 0.188: 0..1 bank intensity adds subtle aerodynamic air rush. */
  bank?: number;
}

export interface AudioScene {
  /** 0 = street level … 1 = far overview. */
  zoom: number;
  hour: number;
  weather: "clear" | "cloud" | "rain";
  /** 0..1 densities around the camera target. */
  traffic: number;
  green: number;
  coast: number;
  harbor: number;
  airport: number;
  homes: number;
  farms: number;
  /** A town hall is close enough to hear its bell. */
  bell: number;
  /** Stereo hint −1..1 for the nearest coast. */
  coastPan: number;
  playing: boolean;
}

interface EngineApi {
  ride: (sample: RideAudio | null) => void;
  plane: (sample: PlaneAudio | null) => void;
  pitbike: (sample: PitbikeAudio | null) => void;
  excavator: (sample: ExcavatorAudio | null) => void;
  wakeboard: (sample: WakeboardAudio | null) => void;
  surf: (sample: SurfAudio | null) => void;
  snowboard: (sample: SnowboardAudio | null) => void;
  sound: (sound: Sound, level: number, pan: number) => void;
  speak: (pitch: number, vowel: number) => void;
  loop: (sound: LoopSound, level: number, speed: number) => void;
  song: (song: number, since: number) => void;
  songLevel: (loud: number, clear: number) => void;
  mode: (mode: AudioMode) => void;
  apply: (settings: AudioSettings) => void;
  cue: (cue: Cue) => void;
  scene: (scene: AudioScene) => void;
  resume: () => void;
  suspend: () => void;
}

let settings = loadAudioSettings();
let engine: EngineApi | null = null;
let loading: Promise<void> | null = null;
let gesture = false;
let lastScene: AudioScene | null = null;
let lastMode: AudioMode = "normal";
let pendingCue: Cue | null = null;
const listeners = new Set<(settings: AudioSettings) => void>();

function wanted(): boolean {
  return gesture && !settings.muted && (settings.musicOn || settings.ambienceOn || settings.uiOn) && settings.master > 0;
}

function ensureEngine(): void {
  if (engine || loading || !wanted()) return;
  loading = import("./engine.ts")
    .then((mod) => {
      engine = mod.createAudioEngine(settings);
      if (lastScene) engine?.scene(lastScene);
      if (lastMode !== "normal") engine?.mode(lastMode);
      if (record.song >= 0) engine?.song(record.song, (Date.now() - record.start) / 1000);
      if (pendingCue && engine) engine.cue(pendingCue);
      pendingCue = null;
    })
    .catch(() => {
      /* audio unsupported – stay silent */
    })
    .finally(() => {
      loading = null;
    });
}

/** Call from a user gesture (browser autoplay rules). */
export function unlockAudio(): void {
  gesture = true;
  if (engine) engine.resume();
  else ensureEngine();
}

/** When something with a menu sound of its own was last heard, see `listenToMenus`. */
let heard = 0;

export function playSound(sound: Sound, level = 1, pan = 0): void {
  heard = performance.now();
  if (!settings.muted) engine?.sound(sound, level, pan);
}

/** A syllable of somebody talking. */
export function speak(pitch: number, vowel: number): void {
  if (!settings.muted) engine?.speak(pitch, vowel);
}

export function loopSound(sound: LoopSound, level: number, speed = 0): void {
  if (!settings.muted) engine?.loop(sound, level, speed);
}

const QUIET = ".walk-hud, .skate-hud, .snowboard-hud, .wakeboard-hud, .pb-hud, .plane-hud, .balloon-hud, .brawl-hud, .excavator-hud, [data-quiet]";

/** Every button answers, unless what it does is already heard. The controls of a ride stay silent. */
export function listenToMenus(root: Document): void {
  root.addEventListener("click", (event) => {
    if (!event.isTrusted && !(root.defaultView as { __allClicks?: boolean } | null)?.__allClicks) return;
    const button = (event.target as Element | null)?.closest?.("button, [role=tab], [role=button], summary");
    if (!button || (button as HTMLButtonElement).disabled || button.closest(QUIET)) return;
    const kind: Sound = button.matches("[role=tab], [class*=tab]") ? "tab" : /schlie|close|zurück/i.test(`${button.getAttribute("aria-label") ?? ""} ${button.className}`) ? "close" : "tap";
    const since = performance.now();
    window.setTimeout(() => {
      if (heard < since - 40) playSound(kind);
    }, 0);
  }, true);
}

export function playSfx(cue: Cue): void {
  heard = performance.now();
  if (settings.muted) return;
  if (!engine) {
    if (loading) pendingCue = cue;
    return;
  }
  engine.cue(cue);
}

/** 0.137: call every frame in the park (null elsewhere): chain lift, rolling, wind, brakes, a very quiet cheer. */
let rideSilent = true;
export function updateRideAudio(sample: RideAudio | null): void {
  if (settings.muted) sample = null;
  if (!sample && rideSilent) return;
  rideSilent = !sample;
  engine?.ride(sample);
}

let planeSilent = true;
export function updatePitbikeAudio(sample: PitbikeAudio | null): void {
  if (!engine) return;
  engine.pitbike(sample);
}

export function updateExcavatorAudio(sample: ExcavatorAudio | null): void {
  if (!engine) return;
  engine.excavator(sample);
}

export function updateWakeboardAudio(sample: WakeboardAudio | null): void {
  if (!engine) return;
  engine.wakeboard(sample);
}

export function updateSurfAudio(sample: SurfAudio | null): void {
  if (!engine) return;
  engine.surf(sample);
}

export function updateSnowboardAudio(sample: SnowboardAudio | null): void {
  if (!engine) return;
  engine.snowboard(sample);
}

export function updatePlaneAudio(sample: PlaneAudio | null): void {
  if (settings.muted) sample = null;
  if (!sample && planeSilent) return;
  planeSilent = !sample;
  engine?.plane(sample);
}

/** 0.188: Smoothly crossfade ambience & acoustic color when entering/leaving special 3D modes. */
export function setAudioMode(mode: AudioMode): void {
  if (mode === lastMode) return;
  lastMode = mode;
  engine?.mode(mode);
}

/** What lies on the record player, and when (Date.now) it was put on: friends hear the same bar. */
let record = { song: -1, start: 0 };
export function playRecord(song: number, start = Date.now()): void {
  if (song === record.song && start === record.start) return;
  record = { song, start };
  engine?.song(song, (Date.now() - start) / 1000);
}
/** `loud` 0–1, `clear` 0 (next room, only the bass) – 1. */
export function recordLevel(loud: number, clear: number): void {
  if (record.song >= 0) engine?.songLevel(loud, clear);
}

export function updateAudioScene(scene: AudioScene): void {
  lastScene = scene;
  engine?.scene(scene);
}

export function getAudioSettings(): AudioSettings {
  return { ...settings };
}

export function setAudioSettings(patch: Partial<AudioSettings>): AudioSettings {
  settings = { ...settings, ...patch };
  saveAudioSettings(settings);
  if (engine) {
    engine.apply(settings);
    if (settings.muted && !planeSilent) {
      planeSilent = true;
      engine.plane(null);
      engine.pitbike(null);
    }
  }
  else ensureEngine();
  for (const listener of listeners) listener({ ...settings });
  return { ...settings };
}

export function onAudioSettings(listener: (settings: AudioSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function audioLoaded(): boolean {
  return engine !== null;
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (!engine) return;
    if (document.hidden) engine.suspend();
    else if (wanted()) engine.resume();
  });
}
