/**
 * The small sounds of the city, all made of filtered noise and gliding tones: building with different materials,
 * steps on every ground, animals, waves, menus. Loops (rolling, grinding, lift, motors) fade out on their own
 * as soon as nobody asks for them any more, so nothing can get stuck.
 */
import type { LoopSound, Sound } from "./sfx.ts";

interface Bus { near: GainNode; far: GainNode; ui: GainNode }

interface Loop {
  gain: GainNode;
  filters: BiquadFilterNode[];
  tones: OscillatorNode[];
  until: number;
  on: boolean;
}

/** Noise bands [Hz, sharpness, share], tones [Hz, share, shape]; `top` how much higher everything gets at full speed. */
const LOOPS: Record<LoopSound, { bands: readonly (readonly [number, number, number])[]; tones?: readonly (readonly [number, number, OscillatorType])[]; top: number; loud: number; trill?: number }> = {
  rollStreet: { bands: [[420, 0.8, 0.8], [1700, 1.2, 0.35]], top: 0.7, loud: 0.13 },
  rollWood: { bands: [[210, 1.4, 1], [620, 2, 0.5]], top: 0.8, loud: 0.16 },
  rollRough: { bands: [[260, 0.6, 1], [900, 0.6, 0.4]], top: 0.5, loud: 0.17 },
  grindMetal: { bands: [[2350, 9, 1], [3900, 14, 0.8], [980, 5, 0.6]], top: 0.35, loud: 0.3 },
  grindStone: { bands: [[1250, 1.1, 0.8], [420, 1.4, 0.8]], top: 0.4, loud: 0.17 },
  grindWood: { bands: [[540, 2.2, 1], [1400, 2, 0.3]], top: 0.4, loud: 0.2 },
  lift: { bands: [[180, 2, 0.5]], tones: [[49, 0.24, "triangle"], [98.6, 0.12, "sine"]], top: 0.15, loud: 0.1 },
  jetski: { bands: [[900, 0.7, 0.35]], tones: [[58, 0.34, "sawtooth"], [116.8, 0.16, "square"]], top: 1.5, loud: 0.085 },
  motorCar: { bands: [[240, 0.8, 0.3]], tones: [[46, 0.34, "sawtooth"], [69.5, 0.16, "triangle"], [92.6, 0.1, "square"]], top: 1.7, loud: 0.075 },
  motorSled: { bands: [[1300, 0.7, 0.3]], tones: [[74, 0.3, "sawtooth"], [149.2, 0.14, "square"]], top: 1.6, loud: 0.07 },
  screech: { bands: [[1150, 9, 0.8], [1720, 12, 0.5], [800, 2, 0.25]], top: 0.25, loud: 0.13 },
  flutter: { bands: [[520, 1.1, 1]], top: 0.8, loud: 0.09, trill: 9 },
  spray: { bands: [[5200, 0.8, 1], [7900, 1, 0.5], [2600, 1.4, 0.15]], top: 0.15, loud: 0.07 },
  water: { bands: [[760, 0.8, 0.8], [1900, 0.9, 0.3]], top: 0.6, loud: 0.09 },
};

/** Short, narrow bursts carry little sound; measured so that all of them sit at a similar loudness. */
const EVEN: Partial<Record<Sound, number>> = { buildWood: 1.7, buildWater: 2, buildGreen: 1.4, stepStreet: 4, stepGrass: 3, stepSand: 2.3, stepSnow: 3.6, stepWood: 1.1, stepWater: 1.8, liftMast: 3.6, wave: 0.7, townBell: 0.7 };

export class Foley {
  private readonly loops = new Map<LoopSound, Loop>();

  constructor(private readonly ctx: AudioContext, private readonly bus: Bus, private readonly noise: AudioBuffer, private readonly rand: () => number) {}

  /** One syllable of somebody talking: a hum through a mouth that opens. `pitch` in hertz, `vowel` 0..1. */
  speak(pitch: number, vowel: number): void {
    const t = this.ctx.currentTime;
    const mouth = this.ctx.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.Q.value = 1.6;
    mouth.frequency.setValueAtTime(420 + vowel * 500, t);
    mouth.frequency.linearRampToValueAtTime(700 + vowel * 900, t + 0.05);
    mouth.connect(this.place(this.bus.near, 1, 0));
    this.tone(mouth, t, [[0, pitch * 1.04], [0.05, pitch], [0.1, pitch * 0.93]], 0.11, 0.1, "sawtooth", 0.014);
  }

  /** Short burst of noise in a band. */
  private hit(out: AudioNode, at: number, freq: number, q: number, loud: number, length: number, end = freq, rise = 0.003): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.setValueAtTime(freq, at);
    if (end !== freq) band.frequency.exponentialRampToValueAtTime(end, at + length);
    band.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(loud, at + rise);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(band).connect(amp).connect(out);
    src.start(at, this.rand() * 2);
    src.stop(at + length + 0.02);
  }

  /** One tone along a few points in time. */
  private tone(out: AudioNode, at: number, path: readonly (readonly [time: number, freq: number])[], loud: number, length: number, type: OscillatorType = "sine", rise = 0.005): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(path[0]![1], at);
    for (const [t, f] of path.slice(1)) osc.frequency.exponentialRampToValueAtTime(f, at + t);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(loud, at + rise);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  private place(bus: GainNode, level: number, pan: number): AudioNode {
    const gain = this.ctx.createGain();
    gain.gain.value = level;
    if (pan === 0 || !this.ctx.createStereoPanner) {
      gain.connect(bus);
      return gain;
    }
    const side = this.ctx.createStereoPanner();
    side.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    gain.connect(side).connect(bus);
    return gain;
  }

  play(sound: Sound, level = 1, pan = 0): void {
    if (level <= 0.01) return;
    level *= EVEN[sound] ?? 1;
    const t = this.ctx.currentTime;
    const r = this.rand;
    const bend = 0.93 + r() * 0.14;
    const { near, far, ui } = this.bus;
    switch (sound) {
      // ------------------------------------------------ building
      case "buildWood": {
        const o = this.place(ui, level, pan);
        for (let i = 0; i < 3; i += 1) {
          const at = t + i * 0.085 + r() * 0.012;
          this.hit(o, at, 900 * bend, 3, 0.16, 0.06);
          this.tone(o, at, [[0, (250 + i * 34) * bend], [0.05, (205 + i * 34) * bend]], 0.075, 0.09, "triangle");
        }
        break;
      }
      case "buildBrick": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 1500 * bend, 1.2, 0.09, 0.12, 700);
        this.hit(o, t + 0.12, 420 * bend, 1.6, 0.26, 0.11);
        this.tone(o, t + 0.12, [[0, 150 * bend], [0.09, 82]], 0.13, 0.14);
        break;
      }
      case "buildMetal": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 2100, 2, 0.1, 0.04);
        for (const [k, f] of [523, 1412, 2270].entries()) this.tone(o, t, [[0, f * bend], [0.3, f * bend * 0.995]], 0.05 / (k + 1), 0.42 - k * 0.1);
        this.tone(o, t, [[0, 120], [0.1, 66]], 0.12, 0.15);
        break;
      }
      case "buildRoad": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 620 * bend, 0.7, 0.17, 0.24, 260, 0.03);
        this.tone(o, t + 0.05, [[0, 96], [0.12, 58]], 0.13, 0.17);
        break;
      }
      case "buildGreen": {
        const o = this.place(ui, level, pan);
        for (let i = 0; i < 4; i += 1) this.hit(o, t + i * 0.045 + r() * 0.02, 2600 + r() * 1700, 1.4, 0.055, 0.08);
        this.tone(o, t + 0.05, [[0, 190 * bend], [0.08, 120]], 0.075, 0.11);
        break;
      }
      case "buildWater": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 900, 0.8, 0.12, 0.22, 420, 0.012);
        for (let i = 0; i < 3; i += 1) this.tone(o, t + 0.05 + i * 0.06, [[0, 420 + r() * 260], [0.05, 900 + r() * 300]], 0.045, 0.07);
        break;
      }
      case "buildPipe": {
        const o = this.place(ui, level, pan);
        this.tone(o, t, [[0, 330 * bend], [0.12, 320 * bend]], 0.075, 0.2, "triangle");
        this.tone(o, t + 0.07, [[0, 495 * bend], [0.1, 485 * bend]], 0.05, 0.16, "triangle");
        this.hit(o, t, 1300, 4, 0.1, 0.04);
        break;
      }
      case "buildBig": {
        this.play("buildBrick", level, pan);
        const o = this.place(ui, level, pan);
        for (const [i, f] of [392, 523, 659, 784].entries()) this.tone(o, t + 0.16 + i * 0.075, [[0, f], [0.1, f]], 0.05, 0.42, "triangle");
        break;
      }
      // ------------------------------------------------ steps
      case "stepStreet": {
        const o = this.place(near, level, pan);
        this.hit(o, t, 1250 * bend, 1.6, 0.09, 0.035);
        this.hit(o, t + 0.012, 300 * bend, 1.3, 0.14, 0.055);
        break;
      }
      case "stepGrass": {
        const o = this.place(near, level, pan);
        this.hit(o, t, 3100 * bend, 0.9, 0.04, 0.09, 1900, 0.018);
        this.hit(o, t, 240, 1, 0.09, 0.06);
        break;
      }
      case "stepSand": {
        this.hit(this.place(near, level, pan), t, 1500 * bend, 0.6, 0.075, 0.14, 700, 0.03);
        break;
      }
      case "stepSnow": {
        const o = this.place(near, level, pan);
        for (let i = 0; i < 4; i += 1) this.hit(o, t + i * 0.022, 2300 + r() * 900, 5, 0.1, 0.03);
        this.hit(o, t, 480, 1, 0.08, 0.11, 300, 0.02);
        break;
      }
      case "stepWood": {
        const o = this.place(near, level, pan);
        this.hit(o, t, 700 * bend, 2, 0.11, 0.05);
        this.tone(o, t, [[0, 170 * bend], [0.05, 118]], 0.07, 0.08, "triangle");
        break;
      }
      case "stepWater": {
        this.hit(this.place(near, level, pan), t, 1100 * bend, 0.8, 0.12, 0.16, 520, 0.012);
        break;
      }
      case "landSnow": {
        const o = this.place(near, level, pan);
        this.hit(o, t, 900, 0.6, 0.3, 0.26, 260, 0.008);
        this.tone(o, t, [[0, 110], [0.12, 52]], 0.2, 0.17);
        break;
      }
      // ------------------------------------------------ animals
      case "dolphin": {
        const o = this.place(far, level, pan);
        const clicks = 5 + Math.floor(r() * 7);
        for (let i = 0; i < clicks; i += 1) this.hit(o, t + i * (0.05 - i * 0.002), 4200, 6, 0.09, 0.012);
        const at = t + clicks * 0.045;
        const f = 2300 + r() * 900;
        this.tone(o, at, [[0, f], [0.12, f * 1.75], [0.27, f * 1.1], [0.38, f * 1.9]], 0.04, 0.42, "sine", 0.03);
        break;
      }
      case "whale": {
        const o = this.place(far, level, pan);
        this.hit(o, t, 700, 0.6, 0.16, 1.5, 300, 0.12);
        const f = 130 + r() * 50;
        this.tone(o, t + 0.9, [[0, f], [0.9, f * 1.9], [1.9, f * 1.2], [2.6, f * 2.5]], 0.075, 2.8, "sine", 0.4);
        this.tone(o, t + 0.9, [[0, f * 2.01], [0.9, f * 3.8], [1.9, f * 2.42], [2.6, f * 5]], 0.016, 2.7, "triangle", 0.5);
        break;
      }
      case "manatee": {
        const o = this.place(far, level, pan);
        this.hit(o, t, 520, 0.8, 0.13, 0.5, 260, 0.05);
        this.tone(o, t + 0.45, [[0, 610], [0.12, 930], [0.26, 700]], 0.03, 0.3, "triangle", 0.03);
        break;
      }
      case "cow": {
        const o = this.place(far, level, pan);
        const mouth = this.ctx.createBiquadFilter();
        mouth.type = "bandpass";
        mouth.Q.value = 1.6;
        mouth.frequency.setValueAtTime(320, t);
        mouth.frequency.linearRampToValueAtTime(640, t + 0.4);
        mouth.frequency.linearRampToValueAtTime(380, t + 1.2);
        mouth.connect(o);
        this.tone(mouth, t, [[0, 122 * bend], [0.35, 158 * bend], [1.2, 104 * bend]], 0.12, 1.25, "sawtooth", 0.16);
        break;
      }
      case "rooster": {
        const o = this.place(far, level, pan);
        for (const [at, a, b, len] of [[0, 520, 760, 0.16], [0.2, 700, 820, 0.14], [0.38, 760, 1040, 0.24], [0.64, 1080, 560, 0.7]] as const) {
          this.tone(o, t + at, [[0, a * bend], [len * 0.4, b * bend], [len, a * 0.8 * bend]], 0.035, len, "sawtooth", 0.03);
        }
        break;
      }
      case "dog": {
        const o = this.place(far, level, pan);
        for (let i = 0; i < 2 + Math.floor(r() * 2); i += 1) {
          const at = t + i * 0.27 + r() * 0.05;
          this.tone(o, at, [[0, 380 * bend], [0.03, 560 * bend], [0.12, 270 * bend]], 0.045, 0.13, "sawtooth", 0.01);
          this.hit(o, at, 900, 1.2, 0.06, 0.09);
        }
        break;
      }
      case "meow": {
        const o = this.place(near, level, pan);
        const mouth = this.ctx.createBiquadFilter();
        mouth.type = "bandpass";
        mouth.Q.value = 2.2;
        mouth.frequency.setValueAtTime(900, t);
        mouth.frequency.linearRampToValueAtTime(1900, t + 0.18);
        mouth.frequency.linearRampToValueAtTime(800, t + 0.55);
        mouth.connect(o);
        this.tone(mouth, t, [[0, 520 * bend], [0.16, 760 * bend], [0.34, 700 * bend], [0.58, 430 * bend]], 0.13, 0.62, "sawtooth", 0.07);
        break;
      }
      // ------------------------------------------------ at home
      case "bell": {
        const o = this.place(near, level, pan);
        for (const [at, f] of [[0, 659.3], [0.42, 523.3]] as const) for (const [k, v] of [[1, 0.16], [2, 0.05], [3, 0.03]] as const) this.tone(o, t + at, [[0, f * k], [1.1, f * k]], v, 1.2 / k, "sine", 0.004);
        break;
      }
      case "piano": {
        const o = this.place(near, level, pan);
        const start = [0, 3, 5, 7][Math.floor(r() * 4)]!;
        for (const [i, step] of [0, 4, 7, 12, 11, 7, 9, 12].entries()) {
          const f = 261.6 * 2 ** ((step + start) / 12);
          this.tone(o, t + i * 0.17, [[0, f], [0.9, f]], 0.09, 0.95, "triangle", 0.004);
          this.tone(o, t + i * 0.17, [[0, f * 2], [0.5, f * 2]], 0.025, 0.5, "sine", 0.003);
        }
        break;
      }
      case "record": {
        // Two slow bars: bass, soft chords and the needle in the groove
        const o = this.place(near, level, pan);
        for (const [bar, [root, third]] of ([[174.6, 4], [146.8, 3], [196, 4], [130.8, 4]] as const).entries()) {
          const at = t + bar * 1.2;
          this.tone(o, at, [[0, root / 2], [0.5, root / 2]], 0.1, 0.6, "sine", 0.01);
          this.tone(o, at + 0.75, [[0, (root / 2) * 1.5], [0.3, (root / 2) * 1.5]], 0.07, 0.35, "sine", 0.01);
          for (const beat of [0.3, 0.9]) for (const step of [0, third, 7, 10 + (third - 3)]) { const f = root * 2 ** (step / 12) * 2; this.tone(o, at + beat, [[0, f], [0.25, f]], 0.018, 0.3, "triangle", 0.012); }
          this.hit(o, at + 0.3, 6000, 1, 0.02, 0.05);
          this.hit(o, at + 0.9, 6000, 1, 0.02, 0.05);
        }
        for (let i = 0; i < 9; i += 1) this.hit(o, t + r() * 4.7, 3000 + r() * 2500, 5, 0.012, 0.008);
        break;
      }
      case "owl": {
        const o = this.place(far, level, pan);
        for (const [at, len] of [[0, 0.24], [0.42, 0.12], [0.6, 0.55]] as const) this.tone(o, t + at, [[0, 330 * bend], [len, 306 * bend]], 0.045, len, "sine", 0.05);
        break;
      }
      // ------------------------------------------------ world
      case "wave": {
        // Rises, breaks with a deep thump and runs out over the sand
        const o = this.place(far, level, pan);
        this.hit(o, t, 260, 0.6, 0.24, 1.6, 700, 1.1);
        this.tone(o, t + 1, [[0, 74], [0.5, 36]], 0.13, 0.6, "sine", 0.05);
        this.hit(o, t + 1, 900, 0.5, 0.26, 2.2, 340, 0.14);
        this.hit(o, t + 1.5, 3300, 0.6, 0.05, 2.6, 1800, 0.6);
        break;
      }
      case "townBell": {
        const o = this.place(far, level, pan);
        for (const [f, loud, len] of [[262, 0.1, 3.4], [313, 0.05, 2.6], [524, 0.06, 2.2], [789, 0.03, 1.3], [1050, 0.02, 0.8]] as const) this.tone(o, t, [[0, f], [len, f * 0.998]], loud, len, "sine", 0.008);
        this.hit(o, t, 1800, 2, 0.05, 0.04);
        break;
      }
      case "horn": {
        const o = this.place(near, level, pan);
        for (const [f, loud] of [[392, 0.05], [494, 0.045]] as const) this.tone(o, t, [[0, f], [0.32, f]], loud, 0.34, "square", 0.012);
        break;
      }
      case "siren": {
        // Two tones, one after the other, 1.4 s
        const o = this.place(near, level, pan);
        for (const [d, f] of [[0, 440], [0.7, 587]] as const) for (const [k, loud] of [[1, 0.035], [2, 0.012]] as const) this.tone(o, t + d, [[0, f * k], [0.69, f * k]], loud, 0.7, "square", 0.03);
        break;
      }
      case "squirt": {
        const o = this.place(near, level, pan);
        this.hit(o, t, 2600, 0.7, 0.12, 0.5, 1500, 0.08);
        this.hit(o, t + 0.1, 6200, 0.8, 0.05, 0.6, 4200, 0.12);
        break;
      }
      case "whistle": {
        const o = this.place(near, level, pan);
        // The pea makes it rattle: two blows
        for (const [d, len] of [[0, 0.22], [0.32, 0.62]] as const) for (let i = 0; i * 0.034 < len; i += 1) {
          const f = i % 2 ? 2820 : 3060;
          this.tone(o, t + d + i * 0.034, [[0, f], [0.03, f * 0.985]], 0.11, 0.05, "triangle", 0.004);
        }
        this.hit(o, t, 3000, 4, 0.04, 0.9);
        break;
      }
      case "bikeBell": {
        const o = this.place(near, level, pan);
        for (const d of [0, 0.13]) for (const [f, loud, len] of [[2350, 0.09, 0.5], [3120, 0.05, 0.35]] as const) this.tone(o, t + d, [[0, f], [len, f * 0.998]], loud, len, "sine", 0.002);
        break;
      }
      case "liftMast": {
        const o = this.place(near, level, pan);
        for (let i = 0; i < 4; i += 1) this.hit(o, t + i * 0.075, 620 + (i % 2) * 260, 3.5, 0.18, 0.05);
        break;
      }
      // ------------------------------------------------ menus
      case "tap": {
        const o = this.place(ui, level, pan);
        this.tone(o, t, [[0, 640 * bend], [0.025, 430 * bend]], 0.06, 0.045, "triangle", 0.002);
        this.hit(o, t, 2400, 2, 0.025, 0.014);
        break;
      }
      case "tab": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 2700, 1, 0.03, 0.07, 1500, 0.014);
        this.tone(o, t + 0.02, [[0, 540], [0.03, 610]], 0.045, 0.055, "triangle", 0.003);
        break;
      }
      case "close": {
        const o = this.place(ui, level, pan);
        this.tone(o, t, [[0, 520], [0.06, 330]], 0.055, 0.08, "triangle", 0.003);
        this.hit(o, t, 1400, 1, 0.03, 0.09, 600, 0.01);
        break;
      }
      case "open": {
        const o = this.place(ui, level, pan);
        this.hit(o, t, 700, 1, 0.035, 0.1, 1700, 0.02);
        this.tone(o, t + 0.02, [[0, 380], [0.06, 570]], 0.05, 0.09, "triangle", 0.004);
        break;
      }
    }
  }

  /** level 0 … 1, speed 0 … 1. Has to be asked for again and again, otherwise it fades out. */
  loop(name: LoopSound, level: number, speed: number): void {
    const now = this.ctx.currentTime;
    let loop = this.loops.get(name);
    if (!loop) {
      if (level <= 0) return;
      loop = this.start(name);
    }
    const kit = LOOPS[name];
    loop.until = now + 0.3;
    loop.on = level > 0;
    const v = Math.max(0, Math.min(1, speed));
    loop.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * kit.loud, now, 0.05);
    kit.bands.forEach(([freq], i) => loop.filters[i]!.frequency.setTargetAtTime(freq * (1 + kit.top * v), now, 0.07));
    kit.tones?.forEach(([freq], i) => loop.tones[i]!.frequency.setTargetAtTime(freq * (1 + kit.top * v), now, 0.07));
  }

  /** Called a few times per second: whatever nobody asked for goes quiet. */
  tidy(): void {
    const now = this.ctx.currentTime;
    for (const loop of this.loops.values()) {
      if (!loop.on || now < loop.until) continue;
      loop.on = false;
      loop.gain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  private start(name: LoopSound): Loop {
    const ctx = this.ctx;
    const kit = LOOPS[name];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.bus.near);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const mix = ctx.createGain();
    mix.connect(gain);
    if (kit.trill) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = kit.trill;
      const depth = ctx.createGain();
      depth.gain.value = 0.55;
      lfo.connect(depth).connect(mix.gain);
      lfo.start();
    }
    const filters = kit.bands.map(([freq, q, share]) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = freq;
      band.Q.value = q;
      const part = ctx.createGain();
      part.gain.value = share;
      src.connect(band).connect(part).connect(mix);
      return band;
    });
    src.start(0, this.rand() * 2);
    const tones = (kit.tones ?? []).map(([freq, share, type]) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const soft = ctx.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.value = 520;
      const part = ctx.createGain();
      part.gain.value = share;
      osc.connect(soft).connect(part).connect(mix);
      osc.start();
      return osc;
    });
    const loop: Loop = { gain, filters, tones, until: 0, on: true };
    this.loops.set(name, loop);
    return loop;
  }
}
