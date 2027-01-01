/**
 * Cityline sound engine – everything is synthesized with Web Audio (no audio files):
 *
 *  - Music: calm generative ambient piano + warm pads + soft bass in the spirit of
 *    relaxed city-builder soundtracks. Chord progressions, motifs that repeat and vary,
 *    sections that build up and break down, key changes. Brighter in the morning/day,
 *    softer and sparser at night.
 *  - Ambience: traffic hum, wind, surf, rain beds driven by what the camera sees,
 *    plus birds, seagulls and crickets as little events.
 *  - Effects: build thunk, demolish crumble, cash chime, ship horn, plane flyover,
 *    jingles for events / achievements / rank-ups, UI clicks.
 */
import type { AudioSettings } from "./settings.ts";
import { Foley } from "./foley.ts";
import { Jukebox } from "./songs.ts";
import type { AudioMode, AudioScene, Cue, ExcavatorAudio, LoopSound, PitbikeAudio, PlaneAudio, RideAudio, SnowboardAudio, Sound, SurfAudio, WakeboardAudio } from "./sfx.ts";

type Ctx = AudioContext;

const mtof = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Seeded RNG so music stays varied but never repeats identically. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseBuffer(ctx: Ctx, seconds: number, brown = false): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else data[i] = white;
    }
  }
  return buffer;
}

function impulse(ctx: Ctx, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * (1 - t) ** decay * (i < 200 ? i / 200 : 1);
    }
  }
  return buffer;
}

// ------------------------------------------------------------------ music theory

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Scale degrees (0-based) per bar. */
const PROGRESSIONS: number[][] = [
  [0, 4, 5, 3],
  [5, 3, 0, 4],
  [0, 2, 3, 3],
  [3, 0, 4, 5],
  [0, 5, 1, 4],
  [3, 4, 2, 5],
  [0, 3, 5, 4],
];
const NIGHT_PROGRESSIONS: number[][] = [
  [5, 2, 3, 0],
  [5, 3, 0, 0],
  [3, 3, 0, 5],
  [1, 4, 0, 5],
];
/** Tonic (MIDI) of the keys we wander through – warm, piano-friendly keys. */
const KEYS = [60];

function chordTones(tonic: number, degree: number, extended: boolean): number[] {
  const tone = (step: number) => {
    const octave = Math.floor((degree + step) / 7);
    return tonic + MAJOR[(degree + step) % 7] + octave * 12;
  };
  const notes = [tone(0), tone(2), tone(4)];
  if (extended) notes.push(tone(6));
  return notes;
}

function scaleNote(tonic: number, index: number): number {
  const octave = Math.floor(index / 7);
  const step = ((index % 7) + 7) % 7;
  return tonic + MAJOR[step] + octave * 12;
}

// ------------------------------------------------------------------ engine

class Engine {
  private readonly ctx: Ctx;
  private readonly out: GainNode;
  private readonly comp: DynamicsCompressorNode;
  private readonly musicBus: GainNode;
  private readonly ambBus: GainNode;
  private readonly uiBus: GainNode;
  private readonly fxBus: GainNode;
  private readonly reverb: ConvolverNode;
  private readonly reverbSend: GainNode;
  private readonly musicTone: BiquadFilterNode;
  private readonly noise: AudioBuffer;
  private readonly foley: Foley;
  private jukebox: Jukebox | null = null;
  private readonly brown: AudioBuffer;
  private settings: AudioSettings;
  private scene: AudioScene = {
    zoom: 0.5, hour: 7, weather: "clear", traffic: 0, green: 0.5, coast: 0, harbor: 0, airport: 0, homes: 0, farms: 0, bell: 0, coastPan: 0, playing: false,
  };
  private beds: Record<"traffic" | "wind" | "surf" | "rain", { gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }>;
  private timer = 0;
  private nextBar = 0;
  private bar = 0;
  private key = 0;
  private progression: number[] = PROGRESSIONS[0];
  private motif: number[] = [];
  private readonly rand = rng(Date.now() & 0xffffff);
  private nextBird = 0;
  private nextGull = 0;
  private nextCricket = 0;
  private nextHonk = 0;
  private nextWave = 0;
  private nextFarm = 0;
  private nextDog = 0;
  private nextOwl = 0;
  private lastHour = -1;
  private nextFlyover = 0;
  private nextDiveBubble = 0;
  private nextMineDrip = 0;
  private mode: AudioMode = "normal";
  private modeBeds: { dive: GainNode; mine: GainNode; balloon: GainNode } | null = null;
  private lastCue = new Map<Cue, number>();
  /** 0.137: coaster sound beds (built on first use). */
  private excavatorBeds: { bus: GainNode; diesel: OscillatorNode; hydro: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; hydroGain: GainNode } | null = null;
  private surfBeds: {
    swellFilter: BiquadFilterNode;
    swellGain: GainNode;
    carveFilter: BiquadFilterNode;
    carveGain: GainNode;
  } | null = null;
  private wakeboardBeds: { bus: GainNode; motor: OscillatorNode; motorFilter: BiquadFilterNode; motorGain: GainNode; sprayFilter: BiquadFilterNode; sprayGain: GainNode } | null = null;
  private snowboardBeds: { bus: GainNode; windFilter: BiquadFilterNode; windGain: GainNode; carveFilter: BiquadFilterNode; carveGain: GainNode; grindOsc: OscillatorNode; grindGain: GainNode } | null = null;
  private pitbikeBeds: {
    bus: GainNode;
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    filter: BiquadFilterNode;
    gain: GainNode;
  } | null = null;
  private planeBeds: {
    bus: GainNode;
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    propFilter: BiquadFilterNode;
    propGain: GainNode;
    windFilter: BiquadFilterNode;
    windGain: GainNode;
  } | null = null;
  private rideBeds: { roll: GainNode; rollFilter: BiquadFilterNode; wind: GainNode; windFilter: BiquadFilterNode; hum: GainNode; humOsc: OscillatorNode; bus: GainNode } | null = null;
  private nextClack = 0;
  private wasBraking = false;
  private lastCheer = 0;
  private dropHeld = 0;

  constructor(settings: AudioSettings) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC({ latencyHint: "playback" });
    this.settings = settings;
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.ratio.value = 3;
    this.comp.attack.value = 0.01;
    this.comp.release.value = 0.3;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(this.comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx, 3.2, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.9;
    this.reverbSend.connect(this.reverb).connect(this.out);

    this.musicTone = ctx.createBiquadFilter();
    this.musicTone.type = "lowpass";
    this.musicTone.frequency.value = 5200;
    this.musicTone.Q.value = 0.3;
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.musicTone);
    this.musicTone.connect(this.out);
    const musicWet = ctx.createGain();
    musicWet.gain.value = 0.42;
    this.musicTone.connect(musicWet).connect(this.reverbSend);

    this.ambBus = ctx.createGain();
    this.ambBus.connect(this.out);
    const ambWet = ctx.createGain();
    ambWet.gain.value = 0.18;
    this.ambBus.connect(ambWet).connect(this.reverbSend);

    this.uiBus = ctx.createGain();
    this.uiBus.connect(this.out);
    this.fxBus = ctx.createGain();
    this.fxBus.connect(this.ambBus);
    const fxWet = ctx.createGain();
    fxWet.gain.value = 0.3;
    this.fxBus.connect(fxWet).connect(this.reverbSend);

    this.noise = noiseBuffer(ctx, 3);
    this.brown = noiseBuffer(ctx, 4, true);
    this.foley = new Foley(ctx, { near: this.fxBus, far: this.ambBus, ui: this.uiBus }, this.noise, () => this.rand());
    this.beds = {
      traffic: this.bed(this.brown, "lowpass", 380, 0.6),
      wind: this.bed(this.noise, "bandpass", 520, 0.6),
      surf: this.bed(this.brown, "lowpass", 900, 0.4),
      rain: this.bed(this.noise, "highpass", 2000, 0.25),
    };
    this.newSection(true);
    this.apply(settings);
    this.resume();
    this.nextBar = ctx.currentTime + 0.4;
    this.timer = window.setInterval(() => this.tick(), 120);
  }

  // ---------------------------------------------------------------- public

  apply(settings: AudioSettings): void {
    this.settings = settings;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.master;
    this.out.gain.setTargetAtTime(master * 0.9, now, 0.25);
    this.musicBus.gain.setTargetAtTime(settings.musicOn && !this.jukebox?.playing ? settings.music * 0.75 : 0, now, 0.6);
    this.records?.gain.setTargetAtTime(settings.musicOn ? settings.music * 1.1 : 0, now, 0.1);
    this.ambBus.gain.setTargetAtTime(settings.ambienceOn ? settings.ambience : 0, now, 0.5);
    this.uiBus.gain.setTargetAtTime(settings.uiOn ? settings.ui * 0.8 : 0, now, 0.05);
    if (settings.muted || master === 0) this.suspendSoon();
    else this.resume();
  }

  resume(): void {
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private probe: AnalyserNode | null = null;

  /** Diagnostics for tests: context state, bar counter and current output level (RMS). */
  debug(): { state: string; bar: number; key: number; rms: number } {
    if (!this.probe) {
      this.probe = this.ctx.createAnalyser();
      this.probe.fftSize = 2048;
      this.comp.connect(this.probe);
    }
    const data = new Float32Array(this.probe.fftSize);
    this.probe.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
    return { state: this.ctx.state, bar: this.bar, key: this.key, rms: Math.sqrt(sum / data.length) };
  }

  dispose(): void {
    window.clearInterval(this.timer);
    void this.ctx.close();
  }

  /** A record is played (-1 = off); the soft music of the city makes room for it. */
  song(song: number, since: number): void {
    if (song < 0 && !this.jukebox) return;
    this.jukebox ??= new Jukebox(this.ctx, this.recordBus(), this.reverbSend, this.noise);
    this.jukebox.play(song, since);
    this.jukebox.schedule(this.ctx.currentTime + 1.2);
    this.apply(this.settings);
  }
  songLevel(loud: number, clear: number): void {
    this.jukebox?.level(loud, clear);
  }
  private records: GainNode | null = null;
  private recordBus(): GainNode {
    if (!this.records) {
      this.records = this.ctx.createGain();
      this.records.gain.value = 0;
      this.records.connect(this.out);
    }
    return this.records;
  }

  suspend(): void {
    if (this.ctx.state === "running") void this.ctx.suspend();
  }

  private suspendTimer = 0;
  private suspendSoon(): void {
    window.clearTimeout(this.suspendTimer);
    this.suspendTimer = window.setTimeout(() => {
      if (this.settings.muted || this.settings.master === 0) this.suspend();
    }, 600);
  }

  setMode(mode: AudioMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    const now = this.ctx.currentTime;
    if (mode === "dive" || mode === "mine" || mode === "balloon" || this.modeBeds) {
      const mb = this.ensureModeBeds();
      mb.dive.gain.setTargetAtTime(mode === "dive" ? 0.14 : 0, now, 0.42);
      mb.mine.gain.setTargetAtTime(mode === "mine" ? 0.095 : 0, now, 0.45);
      mb.balloon.gain.setTargetAtTime(mode === "balloon" ? 0.048 : 0, now, 0.5);
    }
    this.nextDiveBubble = now + 1.1 + this.rand() * 1.4;
    this.nextMineDrip = now + 1.5 + this.rand() * 2.2;
    this.applySceneBeds(0.42);
  }

  private ensureModeBeds(): NonNullable<Engine["modeBeds"]> {
    if (this.modeBeds) return this.modeBeds;
    const ctx = this.ctx;
    const mk = (buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, lfoHz: number, lfoDepth: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.ambBus);
      src.start();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = lfoHz;
      const depth = ctx.createGain();
      depth.gain.value = lfoDepth;
      lfo.connect(depth).connect(filter.frequency);
      lfo.start();
      return gain;
    };
    this.modeBeds = {
      dive: mk(this.brown, "lowpass", 190, 0.9, 0.14, 48),
      mine: mk(this.brown, "bandpass", 118, 1.8, 0.09, 22),
      balloon: mk(this.noise, "bandpass", 410, 0.75, 0.18, 95),
    };
    return this.modeBeds;
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    this.applySceneBeds(0.9);
  }

  private applySceneBeds(tau: number): void {
    const scene = this.scene;
    const now = this.ctx.currentTime;
    const near = 1 - clamp01(scene.zoom) * 0.65;
    const day = scene.hour >= 6 && scene.hour < 21;
    const rain = scene.weather === "rain";
    const play = scene.playing ? 1 : 0.35;
    const enclosed = this.mode === "dive" || this.mode === "mine";
    const outdoor = enclosed ? 0 : this.mode === "plane" ? 0.25 : 1;
    const trafficMul = this.mode === "balloon" ? 0.35 : outdoor;
    this.ramp(this.beds.traffic.gain, trafficMul * play * near * (0.05 + scene.traffic * 0.5) * (day ? 1 : 0.55), tau);
    this.beds.traffic.filter.frequency.setTargetAtTime(260 + scene.traffic * 320 + near * 120, now, 0.8);
    this.ramp(this.beds.wind.gain, outdoor * (0.018 + clamp01(scene.zoom) * 0.055 + scene.green * 0.02), tau);
    this.ramp(this.beds.surf.gain, outdoor * play * scene.coast * (0.05 + near * 0.12), tau);
    this.beds.surf.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, scene.coastPan)), now, 1);
    // Soft rain bed — keep it as texture, not roar.
    this.ramp(this.beds.rain.gain, outdoor * (rain ? 0.018 + near * 0.014 : 0), tau);
    // Music colour follows the time of day, gently warmed when underwater or underground.
    const bright = this.brightness();
    const targetTone = this.mode === "dive" ? 960 : this.mode === "mine" ? 1380 : 1500 + bright * 4200;
    this.musicTone.frequency.setTargetAtTime(targetTone, now, enclosed ? 0.75 : 1.6);
  }

  cue(cue: Cue): void {
    const now = this.ctx.currentTime;
    const last = this.lastCue.get(cue) ?? -1;
    const gap = cue === "click" ? 0.04 : cue === "place" || cue === "demolish" ? 0.06 : cue === "horn" || cue === "plane" ? 6 : 0.25;
    if (now - last < gap) return;
    this.lastCue.set(cue, now);
    this.resume();
    switch (cue) {
      case "click": this.foley.play("tap"); break;
      case "shutter": this.click(now); this.click(now + 0.09); break;
      case "toggle": this.blip(now, [660, 880], 0.05, 0.03, this.uiBus); break;
      case "place": this.thunk(now); break;
      case "demolish": this.crumble(now); break;
      case "reject": this.blip(now, [240, 180], 0.11, 0.05, this.uiBus, "triangle"); break;
      case "cash": this.chime(now, [1568, 2093], 0.05); break;
      case "goal": this.arp(now, [72, 76, 79, 84], 0.11, 0.07); break;
      case "achievement": this.arp(now, [67, 72, 76, 79, 84, 88], 0.09, 0.07); break;
      case "rank": this.fanfare(now); break;
      case "event": this.chime(now, [880, 1175, 1318], 0.045); break;
      case "win": this.arp(now, [60, 64, 67, 72, 76, 79, 84], 0.1, 0.08); break;
      case "lose": this.blip(now, [330, 262, 196], 0.3, 0.05, this.uiBus, "triangle"); break;
      case "horn": this.shipHorn(now); break;
      case "plane": this.flyover(now); break;
      case "honk": this.honk(now, 0.55); this.honk(now + 0.3, 0.45); break;
      case "splash": this.splash(now); break;
      case "punch": this.brawlPunch(now, false); break;
      case "heavyPunch": this.brawlPunch(now, true); break;
      case "block": this.brawlBlock(now); break;
      case "whoosh": this.brawlWhoosh(now); break;
      case "bell": this.brawlBell(now); break;
      case "burner": this.balloonBurner(now); break;
      case "chute": this.chuteOpen(now); break;
      case "monsterRumble": this.monsterRumble(now); break;
      case "monsterHit": this.monsterHit(now); break;
      case "monsterBite": this.monsterBite(now); break;
      case "monsterFlee": this.monsterFlee(now); break;
      case "pickaxe": this.pickaxeHit(now, false); break;
      case "pickaxeHeavy": this.pickaxeHit(now, true); break;
      case "mineYield": this.chime(now, [1046, 1318, 1568], 0.048); break;
      case "land": this.parachuteLand(now); break;
      case "harpoon": this.harpoonShot(now); break;
      case "gunshot": this.gunshot(now, false); break;
      case "gunshotWide": this.gunshot(now, true); break;
      case "upgrade": this.upgradeSnap(now); break;
      case "mineFuse": this.mineFuse(now); break;
      case "mineBlast": this.mineBlast(now); break;
      case "mineDiscover": this.mineDiscover(now); break;
      case "mineStep": this.mineStep(now); break;
      case "sonarPing": this.sonarPing(now); break;
      case "firework": this.firework(now); break;
      case "thunder": this.thunder(now, 1); break;
      case "thunderFar": this.thunder(now, 0.45); break;
      case "sonarBlip": this.sonarTone(now, 1890, 0.05, 0.16); break;
      case "skatePop": this.skateKnock(now, 1500, 0.2, 0.045); break;
      case "skateLand": this.skateKnock(now, 720, 0.26, 0.09); break;
    }
  }

  sound(sound: Sound, level: number, pan: number): void {
    this.resume();
    this.foley.play(sound, level, pan);
  }

  speak(pitch: number, vowel: number): void {
    this.foley.speak(pitch, vowel);
  }

  loop(sound: LoopSound, level: number, speed: number): void {
    this.foley.loop(sound, level, speed);
  }

  // ---------------------------------------------------------------- 0.203 85cc 2-stroke pitbike audio
  private ensurePitbikeBeds(): NonNullable<Engine["pitbikeBeds"]> {
    if (this.pitbikeBeds) return this.pitbikeBeds;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.fxBus);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(bus);
    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.value = 92;
    const osc2 = ctx.createOscillator();
    osc2.type = "square";
    osc2.frequency.value = 184;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.24;
    osc1.connect(filter);
    osc2.connect(osc2Gain).connect(filter);
    osc1.start();
    osc2.start();
    this.pitbikeBeds = { bus, osc1, osc2, filter, gain };
    return this.pitbikeBeds;
  }

  pitbike(sample: PitbikeAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.pitbikeBeds) return;
      this.pitbikeBeds.gain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const b = this.ensurePitbikeBeds();
    const thr = Math.max(0, Math.min(1, sample.throttle));
    const spd = Math.max(0, Math.min(1, sample.speed / 16));
    const airBoost = sample.airborne ? 28 + Math.abs(sample.whip) * 24 : 0;
    // Crisp 85cc 2-stroke pitch curve (idle ~88Hz -> high-rev ~225Hz)
    const freq = 86 + thr * 72 + spd * 54 + airBoost;
    b.osc1.frequency.setTargetAtTime(freq, now, 0.06);
    b.osc2.frequency.setTargetAtTime(freq * 2.01, now, 0.06);
    b.filter.frequency.setTargetAtTime(340 + thr * 680 + spd * 420 + airBoost * 5, now, 0.07);
    const vol = 0.032 + thr * 0.055 + spd * 0.025;
    b.gain.gain.setTargetAtTime(vol, now, 0.07);
  }

  private ensureExcavatorBeds() {
    if (this.excavatorBeds) return this.excavatorBeds;
    const ctx = this.ctx;
    const bus = this.fxBus;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(bus);
    const diesel = ctx.createOscillator();
    diesel.type = "sawtooth";
    diesel.frequency.value = 44;
    diesel.connect(filter);
    const hydro = ctx.createOscillator();
    hydro.type = "triangle";
    hydro.frequency.value = 320;
    const hydroGain = ctx.createGain();
    hydroGain.gain.value = 0;
    hydro.connect(hydroGain).connect(bus);
    diesel.start();
    hydro.start();
    this.excavatorBeds = { bus, diesel, hydro, filter, gain, hydroGain };
    return this.excavatorBeds;
  }

  excavator(sample: ExcavatorAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.excavatorBeds) return;
      this.excavatorBeds.gain.gain.setTargetAtTime(0, now, 0.12);
      this.excavatorBeds.hydroGain.gain.setTargetAtTime(0, now, 0.1);
      return;
    }
    const b = this.ensureExcavatorBeds();
    const thr = Math.max(0, Math.min(1, sample.throttle));
    const hyd = Math.max(0, Math.min(1, sample.hydraulic));
    b.diesel.frequency.setTargetAtTime(42 + thr * 28 + hyd * 12, now, 0.08);
    b.filter.frequency.setTargetAtTime(160 + thr * 190 + hyd * 120, now, 0.08);
    b.gain.gain.setTargetAtTime(0.032 + thr * 0.04 + hyd * 0.02, now, 0.08);
    b.hydro.frequency.setTargetAtTime(280 + hyd * 140, now, 0.06);
    b.hydroGain.gain.setTargetAtTime(hyd * 0.018, now, 0.06);
  }

  private ensureWakeboardBeds(): NonNullable<Engine["wakeboardBeds"]> {
    if (this.wakeboardBeds) return this.wakeboardBeds;
    const ctx = this.ctx;
    const bus = this.fxBus;

    // Warm marine outboard motor hum
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = "lowpass";
    motorFilter.frequency.value = 220;
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    motorFilter.connect(motorGain).connect(bus);
    const motor = ctx.createOscillator();
    motor.type = "sawtooth";
    motor.frequency.value = 62;
    motor.connect(motorFilter);
    motor.start();

    // Dynamic white-noise water carving & wake spray swoosh
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = "bandpass";
    sprayFilter.frequency.value = 950;
    sprayFilter.Q.value = 0.9;
    const sprayGain = ctx.createGain();
    sprayGain.gain.value = 0;
    noise.connect(sprayFilter).connect(sprayGain).connect(bus);
    noise.start();

    this.wakeboardBeds = { bus, motor, motorFilter, motorGain, sprayFilter, sprayGain };
    return this.wakeboardBeds;
  }

  wakeboard(sample: WakeboardAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.wakeboardBeds) return;
      this.wakeboardBeds.motorGain.gain.setTargetAtTime(0, now, 0.14);
      this.wakeboardBeds.sprayGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const b = this.ensureWakeboardBeds();
    const spd = clamp01(sample.speed);
    const carve = clamp01(sample.carve);
    b.motor.frequency.setTargetAtTime(54 + spd * 42, now, 0.08);
    b.motorFilter.frequency.setTargetAtTime(175 + spd * 240, now, 0.08);
    b.motorGain.gain.setTargetAtTime(0.022 + spd * 0.028, now, 0.08);
    b.sprayFilter.frequency.setTargetAtTime(sample.airborne ? 520 : 820 + carve * 1150, now, 0.07);
    b.sprayGain.gain.setTargetAtTime(sample.airborne ? 0.008 : 0.018 + spd * 0.018 + carve * 0.048, now, 0.06);
  }

  private ensureSurfBeds(): NonNullable<Engine["surfBeds"]> {
    if (this.surfBeds) return this.surfBeds;
    const ctx = this.ctx;
    const bus = this.fxBus;

    const swellNoise = ctx.createBufferSource();
    swellNoise.buffer = this.noise;
    swellNoise.loop = true;
    const swellFilter = ctx.createBiquadFilter();
    swellFilter.type = "lowpass";
    swellFilter.frequency.value = 320;
    const swellGain = ctx.createGain();
    swellGain.gain.value = 0;
    swellNoise.connect(swellFilter).connect(swellGain).connect(bus);
    swellNoise.start();

    const carveNoise = ctx.createBufferSource();
    carveNoise.buffer = this.noise;
    carveNoise.loop = true;
    const carveFilter = ctx.createBiquadFilter();
    carveFilter.type = "bandpass";
    carveFilter.frequency.value = 1150;
    carveFilter.Q.value = 0.85;
    const carveGain = ctx.createGain();
    carveGain.gain.value = 0;
    carveNoise.connect(carveFilter).connect(carveGain).connect(bus);
    carveNoise.start();

    this.surfBeds = { swellFilter, swellGain, carveFilter, carveGain };
    return this.surfBeds;
  }

  surf(sample: SurfAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.surfBeds) return;
      this.surfBeds.swellGain.gain.setTargetAtTime(0, now, 0.16);
      this.surfBeds.carveGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const b = this.ensureSurfBeds();
    const spd = clamp01(sample.speed);
    const carve = clamp01(sample.carve);
    const energy = clamp01(sample.waveEnergy);
    b.swellFilter.frequency.setTargetAtTime(220 + energy * 420, now, 0.1);
    b.swellGain.gain.setTargetAtTime(0.022 + energy * 0.052, now, 0.1);
    b.carveFilter.frequency.setTargetAtTime(sample.paddling ? 680 : 920 + carve * 1250, now, 0.07);
    b.carveGain.gain.setTargetAtTime(sample.paddling ? 0.008 + spd * 0.015 : 0.016 + spd * 0.022 + carve * 0.052, now, 0.06);
  }

  private ensureSnowboardBeds(): NonNullable<Engine["snowboardBeds"]> {
    if (this.snowboardBeds) return this.snowboardBeds;
    const ctx = this.ctx;
    const bus = this.fxBus;

    const windNoise = ctx.createBufferSource();
    windNoise.buffer = this.noise;
    windNoise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 340;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windNoise.connect(windFilter).connect(windGain).connect(bus);
    windNoise.start();

    const carveNoise = ctx.createBufferSource();
    carveNoise.buffer = this.noise;
    carveNoise.loop = true;
    const carveFilter = ctx.createBiquadFilter();
    carveFilter.type = "bandpass";
    carveFilter.frequency.value = 1450;
    carveFilter.Q.value = 1.1;
    const carveGain = ctx.createGain();
    carveGain.gain.value = 0;
    carveNoise.connect(carveFilter).connect(carveGain).connect(bus);
    carveNoise.start();

    const grindOsc = ctx.createOscillator();
    grindOsc.type = "sawtooth";
    grindOsc.frequency.value = 210;
    const grindFilter = ctx.createBiquadFilter();
    grindFilter.type = "bandpass";
    grindFilter.frequency.value = 1100;
    grindFilter.Q.value = 3.2;
    const grindGain = ctx.createGain();
    grindGain.gain.value = 0;
    grindOsc.connect(grindFilter).connect(grindGain).connect(bus);
    grindOsc.start();

    this.snowboardBeds = { bus, windFilter, windGain, carveFilter, carveGain, grindOsc, grindGain };
    return this.snowboardBeds;
  }

  snowboard(sample: SnowboardAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.snowboardBeds) return;
      this.snowboardBeds.windGain.gain.setTargetAtTime(0, now, 0.14);
      this.snowboardBeds.carveGain.gain.setTargetAtTime(0, now, 0.1);
      this.snowboardBeds.grindGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const b = this.ensureSnowboardBeds();
    const spd = clamp01(sample.speed);
    const carve = clamp01(sample.carve);
    const depth = clamp01(sample.snowDepth);
    b.windFilter.frequency.setTargetAtTime(240 + spd * 620, now, 0.08);
    b.windGain.gain.setTargetAtTime(0.012 + spd * 0.036, now, 0.08);
    const onSnow = !sample.airborne && !sample.grinding;
    b.carveFilter.frequency.setTargetAtTime(1100 + carve * 1400 + (1 - depth) * 450, now, 0.06);
    b.carveGain.gain.setTargetAtTime(onSnow ? 0.012 + spd * 0.018 + carve * 0.052 : 0.002, now, 0.05);
    b.grindOsc.frequency.setTargetAtTime(185 + spd * 115, now, 0.05);
    b.grindGain.gain.setTargetAtTime(0, now, 0.04);
    if (sample.grinding) this.foley.loop("grindMetal", 0.55 + spd * 0.45, spd);
  }

  // ---------------------------------------------------------------- 0.184 airplane engine audio

  private ensurePlaneBeds(): NonNullable<Engine["planeBeds"]> {
    if (this.planeBeds) return this.planeBeds;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.fxBus);

    const propFilter = ctx.createBiquadFilter();
    propFilter.type = "lowpass";
    propFilter.frequency.value = 260;
    propFilter.Q.value = 1.1;
    const propGain = ctx.createGain();
    propGain.gain.value = 0;

    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.value = 68;
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 136;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.45;
    osc1.connect(propFilter);
    osc2.connect(osc2Gain).connect(propFilter);
    propFilter.connect(propGain).connect(bus);
    osc1.start();
    osc2.start();

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 460;
    windFilter.Q.value = 0.85;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(bus);
    windSrc.start();

    this.planeBeds = { bus, osc1, osc2, propFilter, propGain, windFilter, windGain };
    return this.planeBeds;
  }

  plane(sample: PlaneAudio | null): void {
    const now = this.ctx.currentTime;
    if (!sample) {
      if (!this.planeBeds) return;
      // Smooth 0.22s decay avoids any abrupt cutoff or click when jumping out or exiting flight.
      this.planeBeds.propGain.gain.setTargetAtTime(0, now, 0.22);
      this.planeBeds.windGain.gain.setTargetAtTime(0, now, 0.22);
      return;
    }
    const b = this.ensurePlaneBeds();
    const thr = clamp01(sample.throttle);
    const spd = clamp01(sample.speed);
    const bank = clamp01(sample.bank ?? 0);
    const cabin = sample.cockpit ? 0.72 : 1;
    const windCabin = sample.cockpit ? 0.66 : 1;
    if (sample.jet) {
      const f = 92 + thr * 68;
      b.osc1.frequency.setTargetAtTime(f, now, 0.14);
      b.osc2.frequency.setTargetAtTime(f * 2.5, now, 0.14);
      b.propFilter.frequency.setTargetAtTime((340 + thr * 520) * cabin, now, 0.16);
      b.propGain.gain.setTargetAtTime((0.015 + thr * 0.022) * (sample.cockpit ? 0.88 : 1), now, 0.16);
      b.windFilter.frequency.setTargetAtTime((520 + thr * 920 + spd * 300 + bank * 260) * windCabin, now, 0.16);
      b.windGain.gain.setTargetAtTime((0.026 + thr * 0.042 + spd * 0.018 + bank * 0.012) * windCabin, now, 0.16);
    } else {
      const f = 54 + thr * 54;
      b.osc1.frequency.setTargetAtTime(f, now, 0.12);
      b.osc2.frequency.setTargetAtTime(f * 1.98, now, 0.12);
      b.propFilter.frequency.setTargetAtTime((210 + thr * 310) * cabin, now, 0.15);
      b.propGain.gain.setTargetAtTime((0.026 + thr * 0.03) * (sample.cockpit ? 0.86 : 1), now, 0.15);
      b.windFilter.frequency.setTargetAtTime((340 + spd * 420 + bank * 180) * windCabin, now, 0.16);
      b.windGain.gain.setTargetAtTime((0.011 + spd * 0.025 + bank * 0.01) * windCabin, now, 0.16);
    }
  }

  // ---------------------------------------------------------------- 0.137 coaster audio

  private ensureRideBeds(): NonNullable<Engine["rideBeds"]> {
    if (this.rideBeds) return this.rideBeds;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.fxBus);
    const loop = (buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(bus);
      src.start();
      return { gain, filter };
    };
    const roll = loop(this.brown, "lowpass", 260, 0.8);
    const wind = loop(this.noise, "bandpass", 700, 0.7);
    const humOsc = ctx.createOscillator();
    humOsc.type = "sawtooth";
    humOsc.frequency.value = 52;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.value = 180;
    const hum = ctx.createGain();
    hum.gain.value = 0;
    humOsc.connect(humFilter).connect(hum).connect(bus);
    humOsc.start();
    this.rideBeds = { roll: roll.gain, rollFilter: roll.filter, wind: wind.gain, windFilter: wind.filter, hum, humOsc, bus };
    return this.rideBeds;
  }

  ride(sample: RideAudio | null): void {
    if (!sample && !this.rideBeds) return;
    const beds = this.ensureRideBeds();
    const now = this.ctx.currentTime;
    const live = sample && sample.speed > 0 ? sample : null;
    if (!live) {
      for (const g of [beds.roll, beds.wind, beds.hum]) g.gain.setTargetAtTime(0, now, 0.15);
      this.wasBraking = false;
      return;
    }
    this.resume();
    // Riding is loud and close; watching from the path is softer and falls off with distance.
    const level = live.onRide ? 1 : 0.42 * live.near * live.near;
    const v = Math.min(1, live.kmh / 90);
    const tau = 0.12;
    beds.roll.gain.setTargetAtTime(level * (live.lift ? 0.05 : 0.04 + v * 0.22), now, tau);
    beds.rollFilter.frequency.setTargetAtTime(180 + v * 620, now, tau);
    const rush = Math.min(1, v * v * 0.9 + live.drop * 0.6 + live.curve * 0.25);
    beds.wind.gain.setTargetAtTime(level * (live.onRide ? 0.2 : 0.07) * rush, now, tau);
    beds.windFilter.frequency.setTargetAtTime(500 + rush * 2200, now, tau);
    beds.hum.gain.setTargetAtTime(live.lift ? level * 0.035 : 0, now, 0.2);
    beds.humOsc.frequency.setTargetAtTime(48 + v * 30, now, 0.3);
    // Chain lift: clack-clack-clack, faster with the train (and the game speed).
    if (live.lift) {
      const rate = Math.max(2.2, Math.min(9, (live.kmh / 12) * 4)) * Math.max(0.5, live.speed);
      if (this.nextClack < now) this.nextClack = now;
      while (this.nextClack < now + 0.25) {
        this.clack(this.nextClack, level);
        this.nextClack += 1 / rate;
      }
    } else this.nextClack = 0;
    // Pneumatic brake hiss on the rising edge.
    if (live.braking && !this.wasBraking) this.brakeHiss(now, level);
    this.wasBraking = live.braking;
    // Drop cheer: very, very quiet and subtle — mechanics and wind stay in front.
    this.dropHeld = live.drop > 0.55 && v > 0.35 ? this.dropHeld + 1 : 0;
    if (this.dropHeld === 6 && now - this.lastCheer > 9) {
      this.lastCheer = now;
      this.cheer(now, level);
    }
  }

  private clack(at: number, level: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400 + this.rand() * 500;
    filter.Q.value = 6;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.05 * level + 0.0005, at + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    src.connect(filter).connect(amp).connect(this.fxBus);
    src.start(at, this.rand() * 2);
    src.stop(at + 0.06);
    // Metallic ring under the click.
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 760 + this.rand() * 60;
    const ring = ctx.createGain();
    ring.gain.setValueAtTime(0.0001, at);
    ring.gain.exponentialRampToValueAtTime(0.012 * level + 0.0003, at + 0.004);
    ring.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    osc.connect(ring).connect(this.fxBus);
    osc.start(at);
    osc.stop(at + 0.08);
  }

  private brakeHiss(at: number, level: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 3200;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.07 * level + 0.0005, at + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.75);
    src.connect(filter).connect(amp).connect(this.fxBus);
    src.start(at, this.rand());
    src.stop(at + 0.8);
  }

  /** Distant crowd "whee": two soft formant-filtered noise swells, barely audible on purpose. */
  private cheer(at: number, level: number): void {
    const ctx = this.ctx;
    for (const [freq, delay] of [[900, 0], [1300, 0.12]] as const) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freq, at + delay);
      filter.frequency.linearRampToValueAtTime(freq * 1.25, at + delay + 0.6);
      filter.Q.value = 9;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, at + delay);
      amp.gain.exponentialRampToValueAtTime(0.0035 * level + 0.0001, at + delay + 0.25);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + delay + 1.1);
      src.connect(filter).connect(amp).connect(this.fxBus);
      src.start(at + delay, this.rand() * 2);
      src.stop(at + delay + 1.2);
    }
  }

  // ---------------------------------------------------------------- scheduler

  private tick(): void {
    if (this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    // Lookahead keeps music steady even when timers are throttled.
    const ahead = now + 1.6;
    let guard = 0;
    while (this.nextBar < ahead && guard < 4) {
      if (this.nextBar < now - 0.5) this.nextBar = now + 0.1;
      this.scheduleBar(this.nextBar);
      this.nextBar += this.barSeconds();
      guard += 1;
    }
    this.jukebox?.schedule(now + 1.2);
    this.ambientEvents(now);
    this.foley.tidy();
  }

  private brightness(): number {
    const h = this.scene.hour;
    if (h < 5 || h >= 22) return 0.12;
    if (h < 7) return 0.12 + ((h - 5) / 2) * 0.6;
    if (h < 18) return 0.72 + Math.sin(((h - 7) / 11) * Math.PI) * 0.28;
    if (h < 22) return 0.72 - ((h - 18) / 4) * 0.6;
    return 0.12;
  }

  private night(): boolean {
    return this.scene.hour < 6 || this.scene.hour >= 21.5;
  }

  private barSeconds(): number {
    const bpm = this.night() ? 62 : 70 + this.brightness() * 6;
    return (60 / bpm) * 4;
  }

  private newSection(first = false): void {
    if (!first && this.rand() < 0.45) {
      const steps = [5, 7, -5, 2, -3];
      const shift = steps[Math.floor(this.rand() * steps.length)];
      const next = this.key + shift;
      this.key = next > 7 || next < -6 ? 0 : next;
    }
    const pool = this.night() ? NIGHT_PROGRESSIONS : PROGRESSIONS;
    this.progression = pool[Math.floor(this.rand() * pool.length)];
    // Motif: 8 eighth-note slots, scale indices or −1 rests.
    this.motif = [];
    let step = 7 + Math.floor(this.rand() * 4);
    for (let i = 0; i < 8; i += 1) {
      if (this.rand() < 0.38) {
        this.motif.push(-1);
        continue;
      }
      step += [-2, -1, -1, 0, 1, 1, 2][Math.floor(this.rand() * 7)];
      step = Math.max(5, Math.min(13, step));
      this.motif.push(step);
    }
  }

  private scheduleBar(at: number): void {
    const len = this.barSeconds();
    const beat = len / 4;
    const tonic = KEYS[0] + this.key + (this.key > 3 ? -12 : 0);
    const section = Math.floor(this.bar / 8) % 4; // 0 intro, 1 build, 2 full, 3 breakdown
    if (this.bar > 0 && this.bar % 16 === 0) this.newSection();
    const degree = this.progression[this.bar % this.progression.length];
    const bright = this.brightness();
    const night = this.night();
    const chord = chordTones(tonic, degree, true);

    // Pad: always there, the warm bed.
    this.pad(at, len * 1.02, chord.map((note) => note - 12), night ? 0.022 : 0.028, bright);

    // Bass: from build-up on.
    if (section >= 1 && section <= 2) {
      this.bass(at, beat * 3.6, chord[0] - 24, night ? 0.05 : 0.07);
      if (this.rand() < 0.4) this.bass(at + beat * 2.5, beat * 1.4, chord[0] - 24 + 7, 0.035);
    }

    // Piano arpeggio (broken chord), lighter at night.
    const arpChance = night ? 0.45 : section === 0 ? 0.5 : 0.85;
    if (this.rand() < arpChance) {
      const pattern = [0, 1, 2, 1, 3, 2, 1, 2];
      const tones = [chord[0], chord[1], chord[2], chord[3] ?? chord[0] + 12];
      for (let i = 0; i < 8; i += 1) {
        if (night && i % 2 === 1) continue;
        if (this.rand() < 0.18) continue;
        const note = tones[pattern[i]] + (i >= 4 && bright > 0.5 ? 12 : 0);
        this.piano(at + i * (beat / 2) + this.human(), note, 0.035 + this.rand() * 0.015, 2.4);
      }
    }

    // Melody: motif with small variations in the full section and breakdown.
    if (section === 2 || (section === 3 && this.rand() < 0.7) || (section === 1 && this.bar % 2 === 1)) {
      const drop = section === 3 ? 7 : 0;
      for (let i = 0; i < 8; i += 1) {
        let step = this.motif[i];
        if (step < 0) continue;
        if (this.rand() < 0.2) step += this.rand() < 0.5 ? 1 : -1;
        const note = scaleNote(tonic, step - drop);
        const fitted = this.fitToChord(note, chord);
        this.piano(at + i * (beat / 2) + this.human(), fitted, 0.06 + this.rand() * 0.02, 3.2);
      }
    }

    // Morning sparkle: celesta bells.
    if (!night && bright > 0.6 && this.rand() < 0.35) {
      const note = chord[1 + Math.floor(this.rand() * 2)] + 24;
      this.bell(at + beat * (1 + Math.floor(this.rand() * 3)), note, 0.018);
    }
    this.bar += 1;
  }

  private fitToChord(note: number, chord: number[]): number {
    // On strong clashes (semitone against a chord tone) step to the nearest chord tone.
    for (const tone of chord) {
      const d = (((note - tone) % 12) + 12) % 12;
      if (d === 1 || d === 11) return note + (d === 1 ? -1 : 1);
    }
    return note;
  }

  private human(): number {
    return (this.rand() - 0.5) * 0.03;
  }

  // ---------------------------------------------------------------- instruments

  private piano(at: number, midi: number, velocity: number, decay: number): void {
    const ctx = this.ctx;
    const freq = mtof(midi);
    const amp = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.setValueAtTime(Math.min(9000, freq * 6), at);
    tone.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.6), at + decay * 0.6);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(velocity, at + 0.008);
    amp.gain.exponentialRampToValueAtTime(velocity * 0.35, at + 0.35);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    const partials: [number, number, OscillatorType][] = [[1, 1, "triangle"], [2, 0.32, "sine"], [3, 0.1, "sine"]];
    for (const [ratio, level, type] of partials) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq * ratio * (1 + (this.rand() - 0.5) * 0.0015);
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(tone);
      osc.start(at);
      osc.stop(at + decay + 0.05);
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, (midi - 66) / 30));
    tone.connect(amp).connect(pan).connect(this.musicBus);
  }

  private pad(at: number, length: number, notes: number[], level: number, bright: number): void {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.6;
    filter.frequency.setValueAtTime(500 + bright * 900, at);
    filter.frequency.linearRampToValueAtTime(700 + bright * 1400, at + length * 0.5);
    filter.frequency.linearRampToValueAtTime(500 + bright * 900, at + length);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(level, at + Math.min(1.6, length * 0.35));
    amp.gain.setValueAtTime(level, at + length * 0.75);
    amp.gain.linearRampToValueAtTime(0.0001, at + length + 1.2);
    for (const note of notes) {
      for (const detune of [-7, 6]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = mtof(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(at);
        osc.stop(at + length + 1.3);
      }
    }
    filter.connect(amp).connect(this.musicBus);
  }

  private bass(at: number, length: number, midi: number, level: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = mtof(midi);
    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.value = mtof(midi);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.25;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + 0.04);
    amp.gain.exponentialRampToValueAtTime(level * 0.5, at + length * 0.5);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(amp);
    sub.connect(subGain).connect(amp);
    amp.connect(this.musicBus);
    osc.start(at);
    sub.start(at);
    osc.stop(at + length + 0.05);
    sub.stop(at + length + 0.05);
  }

  private bell(at: number, midi: number, level: number): void {
    const ctx = this.ctx;
    const freq = mtof(midi);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 2.6);
    for (const [ratio, gain] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(amp);
      osc.start(at);
      osc.stop(at + 2.7);
    }
    amp.connect(this.musicBus);
  }

  // ---------------------------------------------------------------- ambience

  private bed(buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number): { gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode } {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = this.rand() * 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    src.connect(filter).connect(gain).connect(pan).connect(this.ambBus);
    src.start();
    // Slow swells so beds breathe (surf, wind).
    const lfo = ctx.createOscillator();
    lfo.frequency.value = type === "bandpass" ? 0.06 : 0.11 + this.rand() * 0.05;
    const depth = ctx.createGain();
    depth.gain.value = type === "bandpass" ? 220 : type === "lowpass" && freq > 600 ? 380 : 40;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    return { gain, filter, pan };
  }

  private ramp(gain: GainNode, value: number, tau = 0.9): void {
    gain.gain.setTargetAtTime(Math.max(0, value), this.ctx.currentTime, tau);
  }

  private ambientEvents(now: number): void {
    const s = this.scene;
    if (!this.settings.ambienceOn) return;
    if (this.mode === "dive") {
      if (now > this.nextDiveBubble) {
        this.diveBubble(now);
        this.nextDiveBubble = now + 2.2 + this.rand() * 3.4;
      }
      return;
    }
    if (this.mode === "mine") {
      if (now > this.nextMineDrip) {
        this.mineDrip(now);
        this.nextMineDrip = now + 2.8 + this.rand() * 4.8;
      }
      return;
    }
    if (!s.playing || this.mode === "plane") return;
    const near = 1 - clamp01(s.zoom) * 0.7;
    const day = s.hour >= 5.5 && s.hour < 20.5;
    const rain = s.weather === "rain";
    if (day && !rain && s.green > 0.12 && now > this.nextBird) {
      this.birdSong(now, near * (0.4 + s.green));
      this.nextBird = now + 1.5 + this.rand() * (7 - s.green * 4);
    }
    if (day && (s.coast > 0.15 || s.harbor > 0.2) && now > this.nextGull) {
      this.gull(now, near * Math.max(s.coast, s.harbor));
      this.nextGull = now + 5 + this.rand() * 12;
    }
    if (!day && !rain && s.green > 0.1 && now > this.nextCricket) {
      this.crickets(now, near * (0.3 + s.green * 0.7));
      this.nextCricket = now + 0.8 + this.rand() * 2.2;
    }
    // Single breakers instead of an even hiss, the closer the clearer
    if (s.coast > 0.12 && s.zoom < 0.7 && now > this.nextWave) {
      if (this.nextWave > 0) this.foley.play("wave", s.coast * near * (0.45 + this.rand() * 0.4), s.coastPan * 0.8);
      this.nextWave = now + 4.5 + this.rand() * 5;
    }
    if (s.farms > 0 && s.zoom < 0.5 && !rain && now > this.nextFarm) {
      if (this.nextFarm > 0 && s.hour >= 5 && s.hour < 21) this.foley.play(s.hour < 8 ? "rooster" : "cow", near * (0.35 + s.farms * 0.4), this.rand() * 1.2 - 0.6);
      this.nextFarm = now + 11 + this.rand() * 18;
    }
    if (s.homes > 0.15 && s.zoom < 0.35 && now > this.nextDog) {
      if (this.nextDog > 0) this.foley.play("dog", near * 0.35, this.rand() * 1.4 - 0.7);
      this.nextDog = now + 24 + this.rand() * 40;
    }
    if (!day && s.green > 0.3 && s.zoom < 0.5 && now > this.nextOwl) {
      if (this.nextOwl > 0) this.foley.play("owl", near * 0.6, this.rand() * 1.4 - 0.7);
      this.nextOwl = now + 18 + this.rand() * 26;
    }
    // The bell of the town hall: morning, noon and evening
    const hour = Math.floor(s.hour);
    if (hour !== this.lastHour) {
      if (s.bell > 0 && s.zoom < 0.6 && (hour === 8 || hour === 12 || hour === 18) && this.lastHour >= 0) this.foley.play("townBell", near * 0.7);
      this.lastHour = hour;
    }
    if (s.traffic > 0.3 && now > this.nextHonk) {
      if (this.rand() < 0.5) this.honk(now, near * s.traffic);
      this.nextHonk = now + 9 + this.rand() * 20;
    }
    if (s.airport > 0.25 && day && now > this.nextFlyover) {
      if (this.nextFlyover > 0) this.flyover(now, s.airport * near);
      this.nextFlyover = now + 26 + this.rand() * 30;
    }
  }

  private birdSong(at: number, level: number): void {
    const ctx = this.ctx;
    const notes = 2 + Math.floor(this.rand() * 4);
    const base = 2600 + this.rand() * 1800;
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.rand() * 1.6 - 0.8;
    pan.connect(this.ambBus);
    for (let i = 0; i < notes; i += 1) {
      const t = at + i * (0.09 + this.rand() * 0.07);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const f = base * (0.85 + this.rand() * 0.35);
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * (this.rand() < 0.5 ? 1.35 : 0.7), t + 0.07);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(0.018 * level + 0.002, t + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(amp).connect(pan);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  private gull(at: number, level: number): void {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.scene.coastPan * 0.7 + (this.rand() - 0.5) * 0.4;
    pan.connect(this.ambBus);
    const calls = 1 + Math.floor(this.rand() * 3);
    for (let i = 0; i < calls; i += 1) {
      const t = at + i * 0.32;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(1350, t);
      osc.frequency.linearRampToValueAtTime(1750, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(820, t + 0.26);
      const vib = ctx.createOscillator();
      vib.frequency.value = 28;
      const vibDepth = ctx.createGain();
      vibDepth.gain.value = 40;
      vib.connect(vibDepth).connect(osc.frequency);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1500;
      band.Q.value = 2.2;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(0.035 * level + 0.002, t + 0.03);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(band).connect(amp).connect(pan);
      osc.start(t);
      vib.start(t);
      osc.stop(t + 0.3);
      vib.stop(t + 0.3);
    }
  }

  private crickets(at: number, level: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 4300 + this.rand() * 500;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.rand() * 1.4 - 0.7;
    for (let i = 0; i < 6; i += 1) {
      const t = at + i * 0.045;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(0.006 * level + 0.0005, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    }
    osc.connect(amp).connect(pan).connect(this.ambBus);
    osc.start(at);
    osc.stop(at + 0.32);
  }

  /** 0.174: Crisp water splashdown burst for Wasserrafting boats hitting flat water after a drop. */
  private splash(at: number): void {
    const ctx = this.ctx;
    const dur = 0.42;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const env = Math.pow(1 - i / len, 1.65);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(1150, at);
    filt.frequency.exponentialRampToValueAtTime(420, at + dur);
    filt.Q.value = 0.85;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.linearRampToValueAtTime(0.11, at + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filt).connect(gain).connect(this.uiBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /** 0.177: Punchy thud + crisp slap for Park-Prügelei jab & heavy hits. */
  private brawlPunch(at: number, heavy: boolean): void {
    const ctx = this.ctx;
    // Low body thump
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(heavy ? 145 : 185, at);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 52, at + (heavy ? 0.19 : 0.12));
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(heavy ? 0.28 : 0.19, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + (heavy ? 0.21 : 0.13));
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + (heavy ? 0.23 : 0.15));

    // Impact noise crack
    const dur = heavy ? 0.14 : 0.085;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = heavy ? 900 : 1400;
    filt.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.2 : 0.13, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filt).connect(g).connect(this.uiBus);
    src.start(at);
    src.stop(at + dur + 0.01);
  }

  /** 0.186: Metallic pickaxe ring + rock chip crunch in the underground mine. */
  private pickaxeHit(at: number, heavy: boolean): void {
    const ctx = this.ctx;
    const bend = 0.9 + this.rand() * 0.2;
    const vol = heavy ? 0.12 : 0.042;
    // Metallic clink overtone
    const ring = ctx.createOscillator();
    ring.type = "triangle";
    ring.frequency.setValueAtTime((heavy ? 1820 : 1620) * bend, at);
    ring.frequency.exponentialRampToValueAtTime((heavy ? 1140 : 1080) * bend, at + (heavy ? 0.13 : 0.08));
    const rAmp = ctx.createGain();
    rAmp.gain.setValueAtTime(0.0001, at);
    rAmp.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    rAmp.gain.exponentialRampToValueAtTime(0.0001, at + (heavy ? 0.16 : 0.09));
    ring.connect(rAmp).connect(this.uiBus);
    ring.start(at);
    ring.stop(at + 0.18);
    // Stone impact thud + chip noise
    const thud = ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime((heavy ? 190 : 155) * bend, at);
    thud.frequency.exponentialRampToValueAtTime(58 * bend, at + 0.09);
    const tAmp = ctx.createGain();
    tAmp.gain.setValueAtTime(0.0001, at);
    tAmp.gain.exponentialRampToValueAtTime(heavy ? 0.14 : 0.04, at + 0.005);
    tAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    thud.connect(tAmp).connect(this.uiBus);
    thud.start(at);
    thud.stop(at + 0.12);
    // Rock grit burst
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = (heavy ? 2400 : 1900) * bend;
    bp.Q.value = 1.8;
    const nAmp = ctx.createGain();
    nAmp.gain.setValueAtTime(0.0001, at);
    nAmp.gain.exponentialRampToValueAtTime(heavy ? 0.09 : 0.025, at + 0.006);
    nAmp.gain.exponentialRampToValueAtTime(0.0001, at + (heavy ? 0.12 : 0.065));
    src.connect(bp).connect(nAmp).connect(this.uiBus);
    src.start(at, this.rand() * 0.5);
    src.stop(at + 0.14);
  }

  /** 0.177: Dull padded guard thud when blocking a strike. */
  /** Wood on concrete: a short burst of noise with a dull knock below it. */
  /** One clear tone that runs out, and its echo from the sea floor. */
  private sonarPing(at: number): void {
    this.sonarTone(at, 1240, 0.16, 1.5);
    this.sonarTone(at + 0.42, 1225, 0.05, 1.3);
    this.sonarTone(at + 0.86, 1215, 0.022, 1.2);
  }

  private sonarTone(at: number, tone: number, loud: number, length: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(tone, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.97, at + length);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(loud, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  private skateKnock(at: number, tone: number, loud: number, length: number): void {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * length);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = tone;
    band.Q.value = 0.9;
    const amp = ctx.createGain();
    amp.gain.value = loud;
    src.connect(band).connect(amp).connect(this.uiBus);
    src.start(at);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(tone * 0.24, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.09, at + length);
    const low = ctx.createGain();
    low.gain.setValueAtTime(loud * 0.5, at);
    low.gain.exponentialRampToValueAtTime(0.001, at + length * 1.3);
    osc.connect(low).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + length * 1.4);
  }

  private brawlBlock(at: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.09);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.18, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + 0.11);
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + 0.12);
  }

  /** 0.177: Fast air whoosh for dodge & whiffed swings. */
  private brawlWhoosh(at: number): void {
    const ctx = this.ctx;
    const dur = 0.18;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(450, at);
    filt.frequency.exponentialRampToValueAtTime(1600, at + dur * 0.45);
    filt.frequency.exponentialRampToValueAtTime(380, at + dur);
    filt.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(0.11, at + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filt).connect(g).connect(this.uiBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /** 0.177: Classic metallic ring bell for fight start & K.O.! */
  /** 0.183: Warm filtered gas burner roar for climbing in the hot-air balloon. */
  private balloonBurner(at: number): void {
    const ctx = this.ctx;
    const dur = 0.55;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      const env = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2)) * Math.pow(1 - t, 0.85);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(240, at);
    filt.frequency.linearRampToValueAtTime(380, at + 0.14);
    filt.frequency.exponentialRampToValueAtTime(190, at + dur);
    filt.Q.value = 0.75;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(0.16, at + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filt).connect(g).connect(this.uiBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /** 0.183: Crisp fabric snap + airy decelerating whoosh when the parachute opens. */
  private chuteOpen(at: number): void {
    const ctx = this.ctx;
    const dur = 0.42;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      const snap = t < 0.14 ? Math.sin((t / 0.14) * Math.PI) * 1.35 : 0;
      const tail = Math.pow(1 - t, 1.3) * 0.7;
      data[i] = (Math.random() * 2 - 1) * (snap + tail);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(1100, at);
    filt.frequency.exponentialRampToValueAtTime(320, at + dur);
    filt.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(0.22, at + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filt).connect(g).connect(this.uiBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  private brawlBell(at: number): void {
    const ctx = this.ctx;
    for (const [freq, level, decay] of [[1046, 0.14, 0.65], [1568, 0.08, 0.5], [2489, 0.05, 0.35]] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, at);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(level, at);
      amp.gain.exponentialRampToValueAtTime(0.0008, at + decay);
      osc.connect(amp).connect(this.uiBus);
      osc.start(at);
      osc.stop(at + decay + 0.02);
    }
  }

    private honk(at: number, level: number): void {
    const ctx = this.ctx;
    const amp = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.012 * level + 0.001, at + 0.02);
    amp.gain.setValueAtTime(0.012 * level + 0.001, at + 0.16);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    for (const f of [392, 494]) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + 0.26);
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.rand() * 1.2 - 0.6;
    filter.connect(amp).connect(pan).connect(this.ambBus);
  }

  // ---------------------------------------------------------------- effects

  private shipHorn(at: number): void {
    const ctx = this.ctx;
    const amp = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    const level = 0.08 * (0.5 + Math.max(this.scene.harbor, 0.3));
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + 0.25);
    amp.gain.setValueAtTime(level, at + 1.5);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 2.3);
    for (const f of [98, 123.5, 196]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + 2.4);
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.scene.coastPan * 0.6;
    filter.connect(amp).connect(pan).connect(this.fxBus);
  }

  private flyover(at: number, level = 0.6): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(380, at);
    filter.frequency.linearRampToValueAtTime(1100, at + 2.2);
    filter.frequency.linearRampToValueAtTime(320, at + 5);
    const amp = ctx.createGain();
    const peak = 0.05 * Math.max(0.3, level);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(peak, at + 2.2);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 5.2);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.8, at);
    pan.pan.linearRampToValueAtTime(0.8, at + 5);
    src.connect(filter).connect(amp).connect(pan).connect(this.fxBus);
    src.start(at, this.rand() * 1.5);
    src.stop(at + 5.3);
  }

  /** 0.151: Warm, gentle wood-marimba + soft low thump for placing buildings/paths (subtle pitch variation, never loud). */
  private thunk(at: number): void {
    const ctx = this.ctx;
    const bend = 0.94 + this.rand() * 0.12;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(162 * bend, at);
    osc.frequency.exponentialRampToValueAtTime(68 * bend, at + 0.11);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.11, at + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + 0.18);
    // Warm woody marimba overtone on top
    const wood = ctx.createOscillator();
    wood.type = "triangle";
    wood.frequency.setValueAtTime(420 * bend, at);
    wood.frequency.exponentialRampToValueAtTime(360 * bend, at + 0.065);
    const wAmp = ctx.createGain();
    wAmp.gain.setValueAtTime(0.0001, at);
    wAmp.gain.exponentialRampToValueAtTime(0.032, at + 0.004);
    wAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
    wood.connect(wAmp).connect(this.uiBus);
    wood.start(at);
    wood.stop(at + 0.09);
    // 0.188: Crisp subtle lock-in snap so placement feels tactile and settled.
    const snap = ctx.createOscillator();
    snap.type = "sine";
    snap.frequency.setValueAtTime(980 * bend, at + 0.004);
    snap.frequency.exponentialRampToValueAtTime(520 * bend, at + 0.032);
    const sAmp = ctx.createGain();
    sAmp.gain.setValueAtTime(0.0001, at + 0.004);
    sAmp.gain.exponentialRampToValueAtTime(0.018, at + 0.008);
    sAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.036);
    snap.connect(sAmp).connect(this.uiBus);
    snap.start(at + 0.004);
    snap.stop(at + 0.042);
    // Soft tactile click
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1550 * bend;
    band.Q.value = 3.2;
    const knock = ctx.createGain();
    knock.gain.setValueAtTime(0.032, at);
    knock.gain.exponentialRampToValueAtTime(0.0001, at + 0.042);
    src.connect(band).connect(knock).connect(this.uiBus);
    src.start(at, this.rand());
    src.stop(at + 0.05);
  }

  /** 0.151: Soft, warm wooden-dust settle for demolishing (restrained gain, tactile clatter). */
  private crumble(at: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.brown;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1250, at);
    filter.frequency.exponentialRampToValueAtTime(180, at + 0.36);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.14, at + 0.018);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    src.connect(filter).connect(amp).connect(this.uiBus);
    src.start(at, this.rand() * 2);
    src.stop(at + 0.44);
    for (let i = 0; i < 3; i += 1) {
      this.blip(at + 0.035 + i * 0.068 + this.rand() * 0.025, [135 + this.rand() * 75], 0.055, 0.022, this.uiBus, "triangle");
    }
  }

  private click(at: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1250, at);
    osc.frequency.exponentialRampToValueAtTime(700, at + 0.03);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.045, at + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + 0.05);
  }

  private chime(at: number, freqs: number[], level: number): void {
    freqs.forEach((freq, i) => {
      const t = at + i * 0.08;
      const ctx = this.ctx;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(level, t + 0.005);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      for (const [ratio, g] of [[1, 1], [2.0, 0.25], [3.01, 0.08]] as const) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq * ratio;
        const gain = ctx.createGain();
        gain.gain.value = g;
        osc.connect(gain).connect(amp);
        osc.start(t);
        osc.stop(t + 0.95);
      }
      amp.connect(this.uiBus);
    });
  }

  private arp(at: number, notes: number[], step: number, level: number): void {
    notes.forEach((note, i) => this.chime(at + i * step, [mtof(note)], level * (1 - i * 0.05)));
  }

  private fanfare(at: number): void {
    const ctx = this.ctx;
    const chords = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79, 84]];
    chords.forEach((chord, i) => {
      const t = at + i * 0.18;
      const len = i === chords.length - 1 ? 1.4 : 0.22;
      for (const note of chord) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = mtof(note);
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.exponentialRampToValueAtTime(0.035, t + 0.02);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(amp).connect(this.uiBus);
        osc.start(t);
        osc.stop(t + len + 0.05);
      }
    });
  }

  /** 0.185: Deep underwater leviathan rumble & low moan. */
  private monsterRumble(at: number): void {
    const ctx = this.ctx;
    const dur = 1.65;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(160, at);
    filt.frequency.exponentialRampToValueAtTime(240, at + 0.45);
    filt.frequency.exponentialRampToValueAtTime(90, at + dur);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.18, at + 0.35);
    amp.gain.setValueAtTime(0.16, at + 1.0);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    for (const [f0, f1, type] of [[54, 41, "sawtooth"], [38, 31, "sine"], [81, 63, "triangle"]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, at);
      osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
      osc.connect(filt);
      osc.start(at);
      osc.stop(at + dur + 0.04);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = this.brown;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, at);
    nGain.gain.exponentialRampToValueAtTime(0.11, at + 0.4);
    nGain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    noise.connect(nGain).connect(filt);
    noise.start(at, this.rand() * 2);
    noise.stop(at + dur + 0.04);
    filt.connect(amp).connect(this.fxBus);
  }

  /** 0.185: Dull underwater harpoon impact + monster recoil groan. */
  private monsterHit(at: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(145, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.24);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.24, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    osc.connect(amp).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + 0.3);

    const groan = ctx.createOscillator();
    groan.type = "sawtooth";
    groan.frequency.setValueAtTime(92, at + 0.05);
    groan.frequency.exponentialRampToValueAtTime(56, at + 0.48);
    const gFilt = ctx.createBiquadFilter();
    gFilt.type = "lowpass";
    gFilt.frequency.value = 260;
    const gAmp = ctx.createGain();
    gAmp.gain.setValueAtTime(0.0001, at + 0.05);
    gAmp.gain.exponentialRampToValueAtTime(0.1, at + 0.11);
    gAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    groan.connect(gFilt).connect(gAmp).connect(this.fxBus);
    groan.start(at + 0.05);
    groan.stop(at + 0.54);
  }

  /** 0.185: Underwater sea monster bite / alarm jolt. */
  private monsterBite(at: number): void {
    const ctx = this.ctx;
    const thud = ctx.createOscillator();
    thud.type = "sawtooth";
    thud.frequency.setValueAtTime(180, at);
    thud.frequency.exponentialRampToValueAtTime(34, at + 0.32);
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(620, at);
    filt.frequency.exponentialRampToValueAtTime(110, at + 0.32);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.28, at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
    thud.connect(filt).connect(amp).connect(this.uiBus);
    thud.start(at);
    thud.stop(at + 0.38);

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(750, at);
    bp.frequency.exponentialRampToValueAtTime(190, at + 0.22);
    bp.Q.value = 1.4;
    const nAmp = ctx.createGain();
    nAmp.gain.setValueAtTime(0.0001, at);
    nAmp.gain.exponentialRampToValueAtTime(0.22, at + 0.012);
    nAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    src.connect(bp).connect(nAmp).connect(this.uiBus);
    src.start(at, this.rand());
    src.stop(at + 0.26);

    this.blip(at + 0.08, [311, 233], 0.22, 0.065, this.uiBus, "triangle");
  }

  /** 0.185: Sea monster driven off — descending retreat groan + victory shimmer. */
  private monsterFlee(at: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(78, at);
    osc.frequency.exponentialRampToValueAtTime(34, at + 0.85);
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 180;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.11, at + 0.08);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    osc.connect(filt).connect(amp).connect(this.fxBus);
    osc.start(at);
    osc.stop(at + 0.95);
    this.chime(at + 0.18, [523, 659, 784], 0.055);
  }

  /** 0.188: Soft underwater bubble cluster in dive ambience. */
  private diveBubble(at: number): void {
    const ctx = this.ctx;
    const count = 2 + Math.floor(this.rand() * 3);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (this.rand() - 0.5) * 1.2;
    pan.connect(this.ambBus);
    for (let i = 0; i < count; i += 1) {
      const t = at + i * (0.08 + this.rand() * 0.09);
      const base = 260 + this.rand() * 240;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 2.1, t + 0.075);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(0.016, t + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(amp).connect(pan);
      osc.start(t);
      osc.stop(t + 0.095);
    }
  }

  /** 0.188: Distant reverberant water drip inside the underground mine cavern. */
  private mineDrip(at: number): void {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (this.rand() - 0.5) * 1.4;
    pan.connect(this.fxBus);
    const base = 920 + this.rand() * 540;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, at + 0.048);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.014, at + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    osc.connect(amp).connect(pan);
    osc.start(at);
    osc.stop(at + 0.1);
  }

  /** 0.188: Soft grounded touchdown + canopy settle when landing by parachute. */
  private parachuteLand(at: number): void {
    const ctx = this.ctx;
    const thud = ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime(118, at);
    thud.frequency.exponentialRampToValueAtTime(46, at + 0.14);
    const tAmp = ctx.createGain();
    tAmp.gain.setValueAtTime(0.0001, at);
    tAmp.gain.exponentialRampToValueAtTime(0.11, at + 0.012);
    tAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    thud.connect(tAmp).connect(this.uiBus);
    thud.start(at);
    thud.stop(at + 0.2);

    const rustle = ctx.createBufferSource();
    rustle.buffer = this.noise;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(1150, at + 0.03);
    filt.frequency.exponentialRampToValueAtTime(520, at + 0.28);
    filt.Q.value = 1.1;
    const rAmp = ctx.createGain();
    rAmp.gain.setValueAtTime(0.0001, at + 0.03);
    rAmp.gain.exponentialRampToValueAtTime(0.04, at + 0.08);
    rAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    rustle.connect(filt).connect(rAmp).connect(this.fxBus);
    rustle.start(at + 0.03, this.rand() * 1.5);
    rustle.stop(at + 0.34);
  }

  /** 0.188: Crisp underwater pneumatic harpoon release + short bubble trail. */
  private harpoonShot(at: number): void {
    const ctx = this.ctx;
    const twang = ctx.createOscillator();
    twang.type = "triangle";
    twang.frequency.setValueAtTime(360, at);
    twang.frequency.exponentialRampToValueAtTime(115, at + 0.12);
    const tAmp = ctx.createGain();
    tAmp.gain.setValueAtTime(0.0001, at);
    tAmp.gain.exponentialRampToValueAtTime(0.095, at + 0.006);
    tAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    twang.connect(tAmp).connect(this.uiBus);
    twang.start(at);
    twang.stop(at + 0.16);

    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.noise;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(680, at);
    filt.frequency.exponentialRampToValueAtTime(240, at + 0.18);
    filt.Q.value = 1.4;
    const wAmp = ctx.createGain();
    wAmp.gain.setValueAtTime(0.0001, at);
    wAmp.gain.exponentialRampToValueAtTime(0.055, at + 0.015);
    wAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    whoosh.connect(filt).connect(wAmp).connect(this.fxBus);
    whoosh.start(at, this.rand());
    whoosh.stop(at + 0.22);
  }

  /** 0.188: Warm resonant snap + soft two-tone lift for upgrades & unlocks. */
  private upgradeSnap(at: number): void {
    this.thunk(at);
    this.chime(at + 0.045, [784, 1046], 0.042);
  }

  private mineFuse(at: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(3400, at);
    filter.frequency.linearRampToValueAtTime(4800, at + 1.25);
    filter.Q.value = 2.8;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.048, at + 0.08);
    amp.gain.setValueAtTime(0.042, at + 1.05);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 1.32);
    src.connect(filter).connect(amp).connect(this.fxBus);
    src.start(at);
    src.stop(at + 1.35);
  }

  /** A crack when it is near, then rolling that comes back twice. */
  private thunder(at: number, near: number): void {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.setValueAtTime(near > 0.7 ? 1500 : 260, at);
    low.frequency.exponentialRampToValueAtTime(near > 0.7 ? 190 : 120, at + 0.4);
    low.frequency.exponentialRampToValueAtTime(70, at + 4.2);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.34 * near, at + (near > 0.7 ? 0.02 : 0.35));
    for (const [t, v] of [[0.6, 0.12], [1.1, 0.26], [1.8, 0.08], [2.4, 0.15], [4.3, 0.0004]] as const) amp.gain.exponentialRampToValueAtTime(v * near, at + t);
    src.connect(low).connect(amp).connect(this.fxBus);
    src.start(at);
    src.stop(at + 4.4);
  }

  /** Soft thump, then crackling that dies away. */
  private firework(at: number): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(46, at + 0.28);
    const thump = ctx.createGain();
    thump.gain.setValueAtTime(0.0001, at);
    thump.gain.exponentialRampToValueAtTime(0.16, at + 0.012);
    thump.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
    osc.connect(thump).connect(this.fxBus);
    osc.start(at);
    osc.stop(at + 0.36);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    const crackle = ctx.createGain();
    crackle.gain.setValueAtTime(0, at);
    for (let t = 0.12; t < 1.1; t += 0.035 + Math.random() * 0.05) {
      crackle.gain.setValueAtTime(0.05 * (1 - t / 1.15) * (0.4 + Math.random()), at + t);
      crackle.gain.linearRampToValueAtTime(0, at + t + 0.018);
    }
    src.connect(hp).connect(crackle).connect(this.fxBus);
    src.start(at);
    src.stop(at + 1.2);
  }

  /** Hunting rifle: sharp crack, short thump, and the echo that rolls back from the forest. */
  private gunshot(at: number, wide: boolean): void {
    const ctx = this.ctx;
    const burst = (from: number, long: number, loud: number, type: BiquadFilterType, high: number, low: number): void => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(high, from);
      filter.frequency.exponentialRampToValueAtTime(low, from + long);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, from);
      amp.gain.exponentialRampToValueAtTime(loud, from + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, from + long);
      src.connect(filter).connect(amp).connect(this.fxBus);
      src.start(from, this.rand());
      src.stop(from + long + 0.02);
    };
    burst(at, 0.05, 0.26, "highpass", 2600, 1400);
    burst(at, wide ? 0.42 : 0.3, wide ? 0.34 : 0.28, "lowpass", wide ? 2600 : 3800, 180);
    burst(at + 0.24, 0.7, 0.055, "lowpass", 900, 160);
    burst(at + 0.52, 0.9, 0.028, "lowpass", 600, 120);
    const thump = ctx.createOscillator();
    thump.frequency.setValueAtTime(wide ? 130 : 165, at);
    thump.frequency.exponentialRampToValueAtTime(38, at + 0.16);
    const body = ctx.createGain();
    body.gain.setValueAtTime(0.0001, at);
    body.gain.exponentialRampToValueAtTime(0.3, at + 0.004);
    body.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    thump.connect(body).connect(this.fxBus);
    thump.start(at);
    thump.stop(at + 0.22);
  }

  private mineBlast(at: number): void {
    const ctx = this.ctx;
    // Deep subterranean boom
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(118, at);
    osc.frequency.exponentialRampToValueAtTime(28, at + 0.65);
    const boomAmp = ctx.createGain();
    boomAmp.gain.setValueAtTime(0.001, at);
    boomAmp.gain.exponentialRampToValueAtTime(0.28, at + 0.018);
    boomAmp.gain.exponentialRampToValueAtTime(0.0001, at + 0.72);
    osc.connect(boomAmp).connect(this.fxBus);
    osc.start(at);
    osc.stop(at + 0.76);

    // Rock fracture + tumbling rubble noise
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1850, at);
    lp.frequency.exponentialRampToValueAtTime(220, at + 0.95);
    const nAmp = ctx.createGain();
    nAmp.gain.setValueAtTime(0.001, at);
    nAmp.gain.exponentialRampToValueAtTime(0.22, at + 0.025);
    nAmp.gain.exponentialRampToValueAtTime(0.0001, at + 1.05);
    src.connect(lp).connect(nAmp).connect(this.fxBus);
    src.start(at);
    src.stop(at + 1.1);
  }

  private mineDiscover(at: number): void {
    this.arp(at, [72, 76, 79, 84, 88], 0.075, 0.068);
    this.chime(at + 0.14, [1568, 2093, 2637], 0.04);
  }

  private mineStep(at: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 520 + this.rand() * 260;
    filter.Q.value = 2.0;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.022, at + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.065);
    src.connect(filter).connect(amp).connect(this.fxBus);
    src.start(at, this.rand() * 0.4, 0.08);
  }


  private blip(at: number, freqs: number[], duration: number, gain: number, bus: GainNode, type: OscillatorType = "sine"): void {
    freqs.forEach((freq, index) => {
      const start = at + index * 0.05;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(amp).connect(bus);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
  }
}

export function createAudioEngine(settings: AudioSettings): {
  apply: (settings: AudioSettings) => void;
  cue: (cue: Cue) => void;
  scene: (scene: AudioScene) => void;
  mode: (mode: AudioMode) => void;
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
  resume: () => void;
  suspend: () => void;
} {
  const engine = new Engine(settings);
  (window as unknown as { __citylineAudio?: unknown }).__citylineAudio = engine;
  return {
    apply: (next) => engine.apply(next),
    cue: (cue) => engine.cue(cue),
    scene: (scene) => engine.setScene(scene),
    mode: (mode) => engine.setMode(mode),
    ride: (sample) => engine.ride(sample),
    plane: (sample) => engine.plane(sample),
    pitbike: (sample) => engine.pitbike(sample),
    excavator: (sample) => engine.excavator(sample),
    wakeboard: (sample) => engine.wakeboard(sample),
    surf: (sample) => engine.surf(sample),
    snowboard: (sample) => engine.snowboard(sample),
    sound: (sound, level, pan) => engine.sound(sound, level, pan),
    speak: (pitch, vowel) => engine.speak(pitch, vowel),
    loop: (sound, level, speed) => engine.loop(sound, level, speed),
    song: (song, since) => engine.song(song, since),
    songLevel: (loud, clear) => engine.songLevel(loud, clear),
    resume: () => engine.resume(),
    suspend: () => engine.suspend(),
  };
}
