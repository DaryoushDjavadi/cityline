/**
 * The band for the sports: strings, drums and synths are worked out as sound once (plucked string, amplifier, drum skin)
 * and then only played back. Sounds much fuller than bare oscillators and costs the phone less.
 */
import { makeSound } from "./bandSounds.ts";

export type BandVoice = "twang" | "solo" | "clean" | "rhodes" | "brass" | "super" | "pluck" | "flute";
export type BandKit = "rock" | "hop" | "club";

/** Four bars. Sixteenths: see `Band.lay`. Patterns may be 16 or 32 steps long. */
export interface BandPart {
  chords: readonly string[];
  kick: string;
  snare: string;
  /** x closed, o open, r ride. */
  hat: string;
  /** Toms, h m l. */
  tom?: string;
  /** Crash at the beginning. */
  crash?: boolean;
  /** Rhythm guitar: X accent, x open, m with the palm on the strings, - rings on. */
  gtr?: string;
  /** r root, f fifth, o octave, t third, s seventh, F fifth below, l leads to the next chord, - rings on. */
  bass?: string;
  keys?: { voice: BandVoice; line: string; loud?: number };
  /** Broken chord in sixteenths: number = which tone of the chord. */
  arp?: { voice: BandVoice; line: string; loud?: number };
  lead?: { voice: BandVoice; notes: readonly (readonly [step: number, midi: number, length: number])[]; tremolo?: boolean; loud?: number };
  /** Rising noise into the next part. */
  rise?: boolean;
}

export interface BandScore {
  kit: BandKit;
  bass: "pick" | "sub" | "reese" | "synth";
  guitar: "crunch" | "strum";
  parts: Readonly<Record<string, BandPart>>;
  /** The music ducks under every kick drum. */
  pump?: boolean;
  /** Crackle of an old record. */
  dust?: boolean;
}

const ROOTS: Readonly<Record<string, number>> = { C: 48, "C#": 49, D: 50, "D#": 51, Eb: 51, E: 52, F: 53, "F#": 54, G: 55, "G#": 56, A: 45, Bb: 46, B: 47 };
const KINDS: Readonly<Record<string, readonly number[]>> = {
  "": [0, 4, 7, 12], m: [0, 3, 7, 12], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m9: [3, 7, 10, 14], maj9: [4, 7, 11, 14], sus: [0, 5, 7, 12],
};
const chordCache = new Map<string, { root: number; tones: readonly number[]; minor: boolean }>();
export function chordOf(name: string): { root: number; tones: readonly number[]; minor: boolean } {
  let chord = chordCache.get(name);
  if (!chord) {
    const [, root, kind] = /^([A-G][#b]?)(.*)$/.exec(name)!;
    chord = { root: ROOTS[root!]!, tones: KINDS[kind!]!, minor: kind!.startsWith("m") && !kind!.startsWith("maj") };
    chordCache.set(name, chord);
  }
  return chord;
}

/** Finished sounds, the last ones used at the end. */
const shelf = new Map<string, AudioBuffer>();
const SHELF = 170;
function shelve(key: string, data: Float32Array, rate: number): void {
  const buffer = new AudioBuffer({ length: data.length, sampleRate: rate });
  buffer.getChannelData(0).set(data);
  shelf.set(key, buffer);
}
let helper: Worker | null | undefined;
const onTheWay = new Set<string>();
/** Has the helper make what is missing; without a helper it is made on the spot. */
function order(keys: readonly string[], live: boolean): void {
  const missing = keys.filter((key) => !shelf.has(key) && !onTheWay.has(key));
  if (missing.length === 0) return;
  if (live && helper === undefined) {
    try {
      helper = new Worker(new URL("./bandWorker.ts", import.meta.url), { type: "module" });
      helper.addEventListener("message", (event: MessageEvent<{ key: string; data: Float32Array; rate: number }>) => {
        onTheWay.delete(event.data.key);
        shelve(event.data.key, event.data.data, event.data.rate);
      });
      helper.addEventListener("error", () => {
        helper = null;
        onTheWay.clear();
      });
    } catch {
      helper = null;
    }
  }
  if (live && helper) {
    for (const key of missing) onTheWay.add(key);
    helper.postMessage(missing);
    return;
  }
  // One at a time while the game runs, all at once otherwise
  for (const key of live ? missing.slice(0, 1) : missing) {
    const made = makeSound(key);
    shelve(key, made.data, made.rate);
  }
}

/** Every third half tone is worked out, the ones between are played a little faster or slower. */
const near = (midi: number): number => Math.round(midi / 3) * 3;

/** How loud each instrument stands in the picture, and how much room and echo it gets. */
const MIX: Readonly<Record<string, { loud: number; wet: number; echo: number }>> = {
  crunch: { loud: 0.2, wet: 0.1, echo: 0 }, mute: { loud: 0.24, wet: 0.05, echo: 0 }, twang: { loud: 0.3, wet: 0.95, echo: 0.3 }, solo: { loud: 0.2, wet: 0.35, echo: 0.3 },
  clean: { loud: 0.2, wet: 0.3, echo: 0.1 }, rhodes: { loud: 0.17, wet: 0.3, echo: 0.08 }, brass: { loud: 0.19, wet: 0.3, echo: 0.06 }, super: { loud: 0.085, wet: 0.35, echo: 0.1 },
  pluck: { loud: 0.17, wet: 0.35, echo: 0.45 }, flute: { loud: 0.2, wet: 0.45, echo: 0.2 }, bass: { loud: 0.36, wet: 0, echo: 0 }, drums: { loud: 0.52, wet: 0.1, echo: 0 },
};

/** One song being played. Everything hangs on `out` and `wet`, so it can be taken away in one go. */
export class Band {
  private readonly desks = new Map<string, AudioNode>();
  /** While this is set, it only notes which sounds are needed. */
  private needs: Set<string> | null = null;
  private readonly needed: readonly string[];
  private readonly duck: GainNode;
  private readonly echo: GainNode;
  private dustUntil = 0;

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode, private readonly wet: AudioNode, private readonly score: BandScore, private readonly six: number, form: readonly string[]) {
    this.duck = ctx.createGain();
    this.duck.connect(out);
    this.echo = ctx.createGain();
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = Math.min(1.4, six * 6);
    const back = ctx.createGain();
    back.gain.value = 0.34;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    this.echo.connect(delay).connect(tone).connect(back).connect(delay);
    tone.connect(this.duck);
    const needs = (this.needs = new Set<string>());
    form.forEach((part, i) => {
      const next = form[(i + 1) % form.length]!;
      for (let bar = 0; bar < 4; bar += 1) this.lay(part, bar, bar === 3 && next !== part, () => 0, next);
    });
    this.needs = null;
    this.dustUntil = 0;
    this.needed = [...needs];
  }

  /** Are all its sounds there? Asks for them if not. */
  ready(): boolean {
    for (let round = 0; round < 2; round += 1) {
      if (this.needed.every((key) => shelf.has(key))) {
        if (round === 0 && shelf.size > SHELF) {
          for (const key of this.needed) {
            const buffer = shelf.get(key)!;
            shelf.delete(key);
            shelf.set(key, buffer);
          }
          for (const key of [...shelf.keys()].slice(0, Math.min(shelf.size - SHELF, shelf.size - this.needed.length))) shelf.delete(key);
        }
        return true;
      }
      order(this.needed, !(typeof OfflineAudioContext !== "undefined" && this.ctx instanceof OfflineAudioContext));
    }
    return false;
  }

  /** The place of an instrument: volume, side, room. */
  private desk(name: string, pan: number): AudioNode {
    const key = `${name}${pan}`;
    let desk = this.desks.get(key);
    if (!desk) {
      const mix = MIX[name]!;
      const gain = this.ctx.createGain();
      gain.gain.value = mix.loud;
      const side = this.ctx.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(name === "drums" ? this.out : this.duck);
      if (mix.wet) {
        const room = this.ctx.createGain();
        room.gain.value = mix.wet;
        side.connect(room).connect(this.wet);
      }
      if (mix.echo) {
        const send = this.ctx.createGain();
        send.gain.value = mix.echo;
        side.connect(send).connect(this.echo);
      }
      this.desks.set(key, (desk = gain));
    }
    return desk;
  }

  private play(key: string, speed: number, t: number, loud: number, hold: number, fade: number, desk: string, pan: number): AudioBufferSourceNode | null {
    if (this.needs) {
      this.needs.add(key);
      return null;
    }
    const buffer = shelf.get(key);
    if (!buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(loud, t);
    source.connect(gain).connect(this.desk(desk, pan));
    source.start(t);
    if (hold < buffer.duration / speed) {
      gain.gain.setValueAtTime(loud, t + hold);
      gain.gain.linearRampToValueAtTime(0, t + hold + fade);
      source.stop(t + hold + fade + 0.01);
    }
    return source;
  }

  private tone(voice: string, desk: string, t: number, midi: number, seconds: number, loud: number, pan = 0, take = 0, fade = 0.05): AudioBufferSourceNode | null {
    const base = near(midi);
    return this.play(`${voice}/${take}/${base}`, 2 ** ((midi - base) / 12), t, loud, seconds, fade, desk, pan);
  }

  private hit(name: string, t: number, loud: number, pan: number, speed = 1): void {
    // No two strokes are quite the same
    this.play(name, speed * (1 + (Math.random() - 0.5) * 0.03), t, loud * (0.92 + Math.random() * 0.14), 9, 0.1, "drums", pan);
  }

  /** `name` is a part, perhaps with the instruments that are silent there: "A-lg" (l lead, g guitar, b bass, d drums, k keys, a arp). */
  lay(name: string, bar: number, lastBar: boolean, time: (step: number) => number, next: string): void {
    const [id, out = ""] = name.split("-");
    const part = this.score.parts[id!]!;
    const { six } = this;
    const spot = bar % 4;
    const chordAt = (step: number): string => part.chords[Math.floor(((spot * 16 + step) / 64) * part.chords.length)] ?? this.score.parts[next.split("-")[0]!]!.chords[0]!;
    const has = (layer: string): boolean => !out.includes(layer);
    const cell = (line: string, step: number): string => line[(spot * 16 + step) % line.length]!;
    /** Steps until the next sign that is no "-". */
    const length = (line: string, step: number): number => {
      let n = 1;
      while (n < 16 && step + n < 16 && cell(line, step + n) === "-") n += 1;
      return n;
    };
    const human = (): number => Math.random() * 0.006;

    if (has("d")) {
      const { kit } = this.score;
      const fill = lastBar && !part.tom;
      if (part.crash && spot === 0) this.hit("crash", time(0), 0.5, 0.25);
      for (let i = 0; i < 16; i += 1) {
        const t = time(i);
        const filling = fill && i >= 10;
        if (cell(part.kick, i) === "x" && !(filling && i % 4 !== 0)) {
          this.hit(`${kit}:kick`, t, 1, 0);
          if (this.score.pump && !this.needs) {
            this.duck.gain.setValueAtTime(0.32, t);
            this.duck.gain.linearRampToValueAtTime(1, t + six * 3.4);
          }
        }
        const snare = cell(part.snare, i);
        if (filling) {
          if (kit === "rock") this.hit(i < 12 ? `${kit}:snare` : "tom", t, 0.6 + (i - 10) * 0.05, (i - 13) * 0.15, [1, 1, 1.5, 1.5, 1.15, 0.9][i - 10]!);
          else if (i % 2 === 0 || i > 13) this.hit(`${kit}:snare`, t, 0.35 + (i - 10) * 0.07, 0, 1 + (i - 10) * 0.02);
        } else if (snare !== ".") this.hit(`${kit}:snare`, t + (kit === "hop" ? 0.008 : 0), snare === "x" ? 0.8 : 0.24, 0);
        const hat = cell(part.hat, i);
        // Accents on the beat make it move
        const push = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.72 : 0.46;
        if (hat === "x") this.hit(`${kit}:hat`, t + human(), 0.3 * push, 0.28);
        else if (hat === "o") this.hit("open", t, 0.24, 0.28);
        else if (hat === "r") this.hit("ride", t + human(), 0.22 * push, -0.3);
        const tom = part.tom ? cell(part.tom, i) : ".";
        if (tom !== ".") this.hit("tom", t, tom === "h" ? 0.6 : 0.8, tom === "h" ? 0.35 : tom === "m" ? 0 : -0.35, tom === "h" ? 1.5 : tom === "m" ? 1.18 : 0.9);
      }
    }
    if (part.rise && lastBar) this.play("rise", 3 / (16 * six), time(0), 0.5, 99, 0, "drums", 0);
    if (this.score.dust && time(0) >= this.dustUntil) {
      this.dustUntil = time(0) + 4;
      this.play("dust", 1, time(0), 0.1, 99, 0, "drums", 0);
    }

    if (part.bass && has("b")) for (let i = 0; i < 16; i += 1) {
      const sign = cell(part.bass, i);
      if (sign === "." || sign === "-") continue;
      const chord = chordOf(chordAt(i));
      const up = sign === "f" ? 7 : sign === "o" ? 12 : sign === "t" ? (chord.minor ? 3 : 4) : sign === "s" ? 10 : sign === "F" ? -5 : 0;
      const root = sign === "l" ? chordOf(chordAt(16)).root - 1 : chord.root;
      // Deep, but never so deep that a phone cannot play it
      let midi = root - 12 + up;
      while (midi < 31) midi += 12;
      this.tone(this.score.bass, "bass", time(i), midi, length(part.bass, i) * six * 0.96, i % 4 === 0 ? 1 : 0.84);
    }

    if (part.gtr && has("g")) for (let i = 0; i < 16; i += 1) {
      const sign = cell(part.gtr, i);
      if (sign === "." || sign === "-") continue;
      const chord = chordOf(chordAt(i));
      const long = length(part.gtr, i) * six;
      if (this.score.guitar === "crunch") {
        const voice = sign === "m" ? "mute" : "crunch";
        const loud = sign === "X" ? 1 : sign === "x" ? 0.8 : 0.9;
        const root = chord.root < 47 ? chord.root : chord.root - 12 < 40 ? chord.root : chord.root - 12;
        for (const take of [0, 1]) this.tone(voice, voice, time(i) + take * 0.007 + human(), root, long, loud, take ? 0.75 : -0.75, take);
      } else {
        // Strummed: string after string, down on the beat and up between
        const tones = [...chord.tones.map((up) => chord.root + up + (chord.root < 50 ? 12 : 0))];
        if (i % 4 === 2) tones.reverse();
        tones.forEach((midi, k) => this.tone("clean", "clean", time(i) + k * 0.011, midi, sign === "m" ? 0.05 : long, (sign === "X" ? 0.6 : 0.42) * (sign === "m" ? 0.8 : 1), k % 2 ? 0.5 : 0.25));
      }
    }

    if (part.keys && has("k")) for (let i = 0; i < 16; i += 1) {
      const sign = cell(part.keys.line, i);
      if (sign === "." || sign === "-") continue;
      const chord = chordOf(chordAt(i));
      const long = length(part.keys.line, i) * six;
      const loud = (part.keys.loud ?? 1) * (sign === "X" ? 1 : 0.75);
      chord.tones.forEach((up, k) => {
        const midi = chord.root + up + (chord.root + up < 52 ? 12 : 0);
        if (part.keys!.voice === "super") for (const take of [0, 1]) this.tone("super", "super", time(i), midi + 12, long, loud, take ? 0.8 : -0.8, take, 0.08);
        else this.tone(part.keys!.voice, part.keys!.voice, time(i) + k * 0.006, midi, long, loud * 0.62, k % 2 ? 0.3 : -0.3, 0, 0.09);
      });
    }

    if (part.arp && has("a")) for (let i = 0; i < 16; i += 1) {
      const sign = cell(part.arp.line, i);
      if (sign === "." || sign === "-") continue;
      const chord = chordOf(chordAt(i));
      const k = Number(sign);
      this.tone(part.arp.voice, part.arp.voice, time(i), chord.root + 12 + chord.tones[k % 4]! + 12 * Math.floor(k / 4), six * 1.5, (part.arp.loud ?? 0.7) * (i % 4 === 0 ? 1 : 0.75), i % 2 ? 0.55 : -0.55);
    }

    if (part.lead && has("l")) {
      const { voice, notes, tremolo } = part.lead;
      const loud = part.lead.loud ?? 1;
      for (const [step, midi, long] of notes) {
        if (Math.floor(step / 16) !== spot) continue;
        const t = time(step % 16);
        if (tremolo) {
          for (let i = 0; i < long; i += 1) this.tone(voice, voice, t + i * six, midi, six * 1.2, loud * (i % 4 === 0 ? 0.95 : 0.66), 0);
          continue;
        }
        const takes = voice === "super" ? [0, 1] : [0];
        for (const take of takes) {
          const source = this.tone(voice, voice, t, midi, long * six * 0.97, loud * (voice === "super" ? 1.7 : 1), takes.length > 1 ? (take ? 0.5 : -0.5) : 0.08, take, 0.07);
          // Long notes begin to sing
          if (source && long * six > 0.35 && (voice === "solo" || voice === "twang" || voice === "super" || voice === "brass")) {
            const wave = this.ctx.createOscillator();
            const depth = this.ctx.createGain();
            wave.frequency.value = 5.6;
            depth.gain.setValueAtTime(0, t + 0.16);
            depth.gain.linearRampToValueAtTime(voice === "solo" ? 22 : 13, t + 0.5);
            wave.connect(depth).connect(source.detune);
            wave.start(t);
            wave.stop(t + long * six + 0.1);
          }
        }
      }
    }
  }
}
