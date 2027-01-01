/** How the band sounds: strings, amplifier, drum skins and synths, worked out once. Runs beside the game, see bandWorker.ts. */
const RATE = 24000;
const TAU = Math.PI * 2;
const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** The same noise every time, so a sound is the same on every device. */
function dice(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

/** One pole low pass over the whole line (high pass = what it leaves over). */
function low(data: Float32Array, freq: number, rate = RATE): void {
  const a = 1 - Math.exp((-TAU * freq) / rate);
  let y = 0;
  for (let i = 0; i < data.length; i += 1) data[i] = y += a * (data[i]! - y);
}
function high(data: Float32Array, freq: number, rate = RATE): void {
  const a = 1 - Math.exp((-TAU * freq) / rate);
  let y = 0;
  for (let i = 0; i < data.length; i += 1) {
    y += a * (data[i]! - y);
    data[i]! -= y;
  }
}
/** A hill in the sound: the wooden box of an amplifier, the body of a guitar. */
function ring(data: Float32Array, freq: number, q: number, amount: number): void {
  const w = (TAU * freq) / RATE, r = Math.exp(-w / (2 * q)), b1 = 2 * r * Math.cos(w), b2 = -r * r;
  let y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i += 1) {
    const y = (1 - r) * data[i]! + b1 * y1 + b2 * y2;
    y2 = y1;
    y1 = y;
    data[i]! += y * amount;
  }
}
function level(data: Float32Array, to: number): Float32Array {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < data.length; i += 1) data[i]! *= to / top;
  return data;
}

/** Plucked string (Karplus and Strong): a burst of noise that runs round and gets rounder each time. */
function string(into: Float32Array, freq: number, seed: number, loud: number, seconds: number, bright: number, pick: number, from = 0): void {
  const noise = dice(seed);
  const period = RATE / freq;
  const size = Math.floor(period - 0.5);
  const part = period - 0.5 - size;
  const line = new Float32Array(size + 2);
  let smooth = 0;
  for (let i = 0; i < size + 2; i += 1) line[i] = smooth += (noise() - smooth) * bright;
  // Where the pick touches the string
  const gap = Math.max(1, Math.floor(size * pick));
  const shape = line.slice();
  for (let i = 0; i < line.length; i += 1) line[i] = shape[i]! - shape[(i + gap) % line.length]!;
  const keep = 0.001 ** (1 / (freq * seconds));
  let at = 0, before = 0, last = 0;
  for (let i = from; i < into.length; i += 1) {
    const now = line[at]!;
    const next = now * (1 - part) + before * part;
    before = now;
    line[at] = keep * (0.5 * next + 0.5 * last);
    last = next;
    at = (at + 1) % (size + 0 || 1);
    into[i]! += now * loud;
  }
}

/** Tube amplifier and its box. */
function amp(data: Float32Array, drive: number): void {
  high(data, 110);
  level(data, 1);
  for (let i = 0; i < data.length; i += 1) {
    const x = data[i]! * drive;
    data[i] = Math.tanh(x + 0.18) - 0.178;
  }
  low(data, 6200);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.tanh(data[i]! * 1.6);
  low(data, 4300);
  low(data, 5200);
  ring(data, 2300, 1.4, 1.1);
  ring(data, 180, 1.1, 0.5);
  high(data, 75);
}
const fadeEnd = (data: Float32Array, seconds: number): void => {
  const n = Math.floor(seconds * RATE);
  for (let i = 0; i < n; i += 1) data[data.length - 1 - i]! *= i / n;
};

type Maker = (midi: number) => Float32Array;
const size = (seconds: number): Float32Array => new Float32Array(Math.floor(RATE * seconds));

/** Sound of one tone; `take` is a second recording for the other loudspeaker. */
const TONES: Readonly<Record<string, (take: number) => Maker>> = {
  // Power chord through a loud amplifier
  crunch: (take) => (midi) => {
    const out = size(2.1);
    [0, 7, 12].forEach((up, i) => string(out, hertz(midi + up) * (1 + (i - 1 + take * 0.7) * 0.0011), 11 + i * 7 + take * 101, [1, 0.8, 0.6][i]!, 3.2, 0.62, 0.13, i * 40));
    amp(out, 9);
    fadeEnd(out, 0.3);
    return level(out, 0.8);
  },
  mute: (take) => (midi) => {
    const out = size(0.34);
    [0, 7].forEach((up, i) => string(out, hertz(midi + up) * (1 + take * 0.0012), 31 + i * 7 + take * 89, 1 - i * 0.3, 0.32, 0.4, 0.1, i * 20));
    amp(out, 7);
    low(out, 2600);
    fadeEnd(out, 0.08);
    return level(out, 0.85);
  },
  // Single clean string close to the bridge: the sound of surf bands
  twang: () => (midi) => {
    const out = size(1.7);
    string(out, hertz(midi), 5 + midi, 1, 2.1, 0.85, 0.07);
    string(out, hertz(midi) * 1.0016, 77 + midi, 0.5, 1.9, 0.7, 0.11);
    high(out, 140);
    ring(out, 2900, 2, 1.6);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * 1.7);
    low(out, 6500);
    fadeEnd(out, 0.2);
    return level(out, 0.8);
  },
  solo: () => (midi) => {
    const out = size(2.4);
    string(out, hertz(midi), 3 + midi, 1, 5, 0.5, 0.17);
    string(out, hertz(midi) * 1.0012, 53 + midi, 0.6, 4.6, 0.5, 0.21);
    amp(out, 16);
    low(out, 3600);
    fadeEnd(out, 0.4);
    return level(out, 0.75);
  },
  clean: () => (midi) => {
    const out = size(1.5);
    string(out, hertz(midi), 9 + midi, 1, 1.8, 0.5, 0.2);
    ring(out, 420, 1.3, 0.7);
    high(out, 120);
    fadeEnd(out, 0.2);
    return level(out, 0.8);
  },
  pick: () => (midi) => {
    const out = size(1.3);
    string(out, hertz(midi), 21 + midi, 1, 2.6, 0.42, 0.16);
    const top = out.slice();
    high(top, 700);
    low(out, 900);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * 2.2) + top[i]! * 0.5 + Math.sin((TAU * hertz(midi) * i) / RATE) * 0.45 * Math.exp((-i / RATE) * 2.6);
    low(out, 3200);
    fadeEnd(out, 0.15);
    return level(out, 0.85);
  },
  sub: () => (midi) => {
    const out = size(1.9);
    let turn = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      turn += (hertz(midi) * (1 + 1.6 * Math.exp(-t * 55))) / RATE;
      out[i] = Math.tanh(Math.sin(TAU * turn) * 2.1) * Math.exp(-t * 1.5) * Math.min(1, t * 400);
    }
    low(out, 1500);
    fadeEnd(out, 0.3);
    return level(out, 0.9);
  },
  reese: () => (midi) => {
    const out = size(1.9);
    const f = hertz(midi);
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      let sum = 0;
      for (const d of [-0.007, 0.0065, 0.0012]) sum += (((t * f * (1 + d)) % 1) * 2 - 1) * 0.6;
      out[i] = sum + Math.sin(TAU * f * t) * 0.9;
    }
    low(out, 620);
    low(out, 900);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * 2);
    fadeEnd(out, 0.2);
    return level(out, 0.8);
  },
  synth: () => (midi) => {
    const out = size(1);
    const f = hertz(midi);
    let y = 0, v = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      const saw = ((t * f) % 1) * 2 - 1 + (((t * f * 1.004) % 1) < 0.42 ? 0.7 : -0.7);
      const open = 2 * Math.sin((Math.PI * (190 + 2300 * Math.exp(-t * 11))) / RATE);
      v += open * (saw - y - 0.55 * v);
      y += open * v;
      out[i] = Math.tanh(y * 1.4);
    }
    fadeEnd(out, 0.1);
    return level(out, 0.85);
  },
  rhodes: () => (midi) => {
    const out = size(2.1);
    const f = hertz(midi);
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      const bark = 1.5 * Math.exp(-t * 7) + 0.25;
      out[i] = (Math.sin(TAU * f * t + bark * Math.sin(TAU * f * t)) * Math.exp(-t * 1.7) + 0.2 * Math.sin(TAU * f * 7.02 * t) * Math.exp(-t * 16)) * Math.min(1, t * 300) * (1 + 0.12 * Math.sin(TAU * 4.6 * t));
    }
    low(out, 3400);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * 1.5);
    fadeEnd(out, 0.3);
    return level(out, 0.75);
  },
  // A small horn section
  brass: () => (midi) => {
    const out = size(1.5);
    const f = hertz(midi);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      const bend = 1 - 0.02 * Math.exp(-t * 30);
      let sum = 0;
      for (const d of [-0.004, 0.0005, 0.0045]) sum += ((t * f * bend * (1 + d)) % 1) * 2 - 1;
      const open = 1 - Math.exp((-TAU * (500 + 2600 * Math.min(1, t * 22) * Math.exp(-t * 1.8))) / RATE);
      y1 += open * (sum - y1);
      y2 += open * (y1 - y2);
      out[i] = Math.tanh(y2 * 0.8) * Math.min(1, t * 60);
    }
    high(out, 160);
    ring(out, 1100, 2, 0.6);
    fadeEnd(out, 0.2);
    return level(out, 0.75);
  },
  super: (take) => (midi) => {
    const out = size(2.3);
    const f = hertz(midi);
    const turns = [-0.011, -0.0063, -0.002, 0.0017, 0.0062, 0.0108];
    for (let k = 0; k < turns.length; k += 1) {
      const step = (f * (1 + turns[k]! * (take ? -1.1 : 1))) / RATE;
      let phase = ((k * 0.377 + take * 0.21) % 1);
      for (let i = 0; i < out.length; i += 1) {
        phase += step;
        if (phase >= 1) phase -= 1;
        // The corner of the saw is rounded, otherwise it whistles
        const soft = phase < step ? phase / step - 1 : phase > 1 - step ? (phase - 1) / step + 1 : 0;
        out[i]! += phase * 2 - 1 - soft * Math.abs(soft);
      }
    }
    high(out, 170);
    low(out, 5200);
    for (let i = 0; i < 240; i += 1) out[i]! *= i / 240;
    fadeEnd(out, 0.4);
    return level(out, 0.7);
  },
  pluck: () => (midi) => {
    const out = size(0.8);
    const f = hertz(midi);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      const saw = ((t * f) % 1) + ((t * f * 1.006) % 1) - 1;
      const open = 1 - Math.exp((-TAU * (260 + 4200 * Math.exp(-t * 19))) / RATE);
      y1 += open * (saw - y1);
      y2 += open * (y1 - y2);
      out[i] = y2 * Math.exp(-t * 5) * Math.min(1, t * 800);
    }
    fadeEnd(out, 0.1);
    return level(out, 0.75);
  },
  flute: () => (midi) => {
    const out = size(1.8);
    const f = hertz(midi);
    const breath = dice(midi);
    let air = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      air += (breath() - air) * 0.25;
      const sway = 0.06 * Math.min(1, t * 2) * Math.sin(TAU * 5.1 * t);
      out[i] = (Math.sin(TAU * f * t + sway) + 0.28 * Math.sin(TAU * 2 * f * t + sway * 2) + 0.1 * Math.sin(TAU * 3 * f * t) + air * (0.1 + 0.6 * Math.exp(-t * 26))) * Math.min(1, t * 26);
    }
    fadeEnd(out, 0.3);
    return level(out, 0.7);
  },
};

const METAL = [205.3, 304.4, 369.6, 522.7, 800.1, 540.2];
/** Cymbals: six clashing tones and noise, only the top of it. */
function metal(seconds: number, fade: number, pitch: number, noisy: number, seed: number): Float32Array {
  const out = new Float32Array(Math.floor(44100 * seconds));
  const noise = dice(seed);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / 44100;
    let sum = 0;
    for (const f of METAL) sum += (t * f * pitch) % 1 < 0.5 ? 1 : -1;
    out[i] = (sum * 0.13 + noise() * noisy) * Math.exp(-t / fade) * Math.min(1, t * 3000);
  }
  high(out, 6800, 44100);
  high(out, 5200, 44100);
  low(out, 13500, 44100);
  return level(out, 0.8);
}
function drum(seconds: number, tone: (t: number) => number, toneFade: number, noiseLoud: number, noiseFade: number, lowCut: number, highCut: number, drive: number, seed: number, room = 0): Float32Array {
  const out = new Float32Array(Math.floor(44100 * seconds));
  const hiss = new Float32Array(out.length);
  const noise = dice(seed);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / 44100;
    hiss[i] = noise() * (noiseLoud * Math.exp(-t / noiseFade) + room * Math.min(1, t * 60) * Math.exp(-t / 0.16));
  }
  high(hiss, lowCut, 44100);
  low(hiss, highCut, 44100);
  let turn = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / 44100;
    turn += tone(t) / 44100;
    out[i] = Math.tanh((Math.sin(TAU * turn) * Math.exp(-t / toneFade) + hiss[i]!) * drive);
  }
  for (let i = 0; i < 500; i += 1) out[out.length - 1 - i]! *= i / 500;
  return level(out, 0.9);
}
/** Like an old sampler: fewer steps, shorter memory. */
function worn(data: Float32Array): Float32Array {
  for (let i = 0; i < data.length; i += 1) data[i] = i % 2 ? data[i - 1]! : Math.round(data[i]! * 90) / 90;
  low(data, 7200, 44100);
  return level(data, 0.9);
}
const DRUMS: Readonly<Record<string, () => Float32Array>> = {
  "rock:kick": () => drum(0.34, (t) => 50 + 125 * Math.exp(-t * 42), 0.095, 0.5, 0.006, 1800, 9000, 1.9, 1),
  "rock:snare": () => drum(0.5, (t) => 192 + 90 * Math.exp(-t * 60), 0.06, 1.15, 0.095, 900, 10500, 1.5, 2, 0.2),
  "hop:kick": () => worn(drum(0.42, (t) => 46 + 95 * Math.exp(-t * 30), 0.15, 0.35, 0.008, 900, 5000, 2.5, 3)),
  "hop:snare": () => worn(drum(0.36, (t) => 176 + 60 * Math.exp(-t * 50), 0.075, 1.1, 0.085, 600, 7000, 2.1, 4, 0.12)),
  "club:kick": () => drum(0.42, (t) => 48 + 190 * Math.exp(-t * 46), 0.17, 0.3, 0.004, 2500, 9000, 2.2, 5),
  "club:snare": () => {
    const out = new Float32Array(Math.floor(44100 * 0.42));
    const noise = dice(6);
    for (let i = 0; i < out.length; i += 1) {
      const t = i / 44100;
      let clap = 0;
      for (const late of [0, 0.011, 0.023]) if (t >= late) clap += Math.exp(-(t - late) / (late > 0.02 ? 0.1 : 0.007));
      out[i] = noise() * clap + Math.sin(TAU * 198 * t) * 0.9 * Math.exp(-t / 0.05);
    }
    high(out, 700, 44100);
    low(out, 8800, 44100);
    return level(out, 0.9);
  },
  "rock:hat": () => metal(0.12, 0.03, 1.02, 0.9, 7),
  "hop:hat": () => worn(metal(0.1, 0.022, 0.9, 1.1, 8)),
  "club:hat": () => metal(0.1, 0.024, 1.1, 1.2, 9),
  open: () => metal(0.5, 0.17, 1.02, 0.9, 10),
  ride: () => metal(0.9, 0.3, 1.5, 0.25, 11),
  crash: () => metal(2.1, 0.62, 1.27, 1.3, 12),
  tom: () => drum(0.5, (t) => 105 + 70 * Math.exp(-t * 22), 0.17, 0.3, 0.03, 500, 5000, 1.5, 13),
  rise: () => {
    const out = new Float32Array(44100 * 3);
    const noise = dice(14);
    let y = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / out.length;
      y += (0.02 + t * t * 0.5) * (noise() - y);
      out[i] = y * t * t;
    }
    high(out, 400, 44100);
    return level(out, 0.7);
  },
  dust: () => {
    const out = new Float32Array(44100 * 4);
    const noise = dice(15);
    let pop = 0;
    for (let i = 0; i < out.length; i += 1) {
      if (noise() > 0.99978) pop = noise();
      pop *= 0.86;
      out[i] = pop + noise() * 0.012;
    }
    high(out, 600, 44100);
    return level(out, 0.5);
  },
};

/** "hop:kick" is a drum, "crunch/1/45" a voice, its take and the tone. */
export function makeSound(key: string): { data: Float32Array; rate: number } {
  const [voice, take, midi] = key.split("/");
  return midi === undefined ? { data: DRUMS[key]!(), rate: 44100 } : { data: TONES[voice!]!(Number(take))(Number(midi)), rate: RATE };
}
