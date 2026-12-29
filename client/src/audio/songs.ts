/** The records of the home: songs as short scores, played with the same simple voices everywhere. Everybody in the room hears the same bar. */
export type SongVoice = "keys" | "stab" | "organ" | "guitar" | "saw" | "flute";
interface Score {
  id: string;
  name: string;
  bpm: number;
  /** How late the second sixteenth of a pair comes (0 = straight). */
  swing: number;
  /** One chord per bar: root (MIDI) and what sits on top of it. */
  chords: readonly (readonly number[])[];
  /** Sixteenths of one bar: x hit, o soft, . nothing. */
  kick: string;
  snare: string;
  hat: string;
  open: string;
  clap?: boolean;
  /** Bass: sixteenth, semitones above the root, length. */
  bass: readonly (readonly [number, number, number])[];
  comp: { voice: SongVoice; at: readonly (readonly [step: number, length: number])[]; roll?: boolean };
  /** Melody over four bars: sixteenth, MIDI, length. */
  lead: { voice: SongVoice; notes: readonly (readonly [number, number, number])[] };
  /** What plays in each group of four bars: d drums, b bass, c chords, l lead. */
  form: readonly string[];
}

const MIN7 = [0, 3, 7, 10], MAJ7 = [0, 4, 7, 11], MIN = [0, 3, 7, 12], MAJ = [0, 4, 7, 12], DOM = [0, 4, 7, 10];
const at = (root: number, kind: readonly number[]): number[] => kind.map((n) => root + n);

export const SONGS: readonly Score[] = [
  {
    id: "disco", name: "Discokugel", bpm: 116, swing: 0,
    chords: [at(52, MIN7), at(57, DOM), at(50, MAJ7), at(47, MIN7)],
    kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.oo", open: "..x...x...x...x.", clap: true,
    bass: [[0, 0, 1.6], [2, 12, 1.4], [4, 0, 1.6], [6, 12, 1.4], [8, 0, 1.6], [10, 12, 1.4], [12, 7, 1.6], [14, 10, 1.4]],
    comp: { voice: "guitar", at: [[2, 0.6], [5, 0.4], [6, 0.7], [10, 0.6], [13, 0.4], [14, 0.7]] },
    lead: { voice: "saw", notes: [[0, 79, 3], [4, 78, 1.6], [6, 76, 5], [14, 74, 1.6], [16, 73, 6], [24, 76, 3], [28, 81, 3], [32, 78, 6], [40, 76, 1.6], [42, 74, 5], [48, 74, 3], [52, 73, 3], [56, 71, 6]] },
    form: ["d", "db", "dbc", "dbcl", "dbcl", "bc", "dbcl", "dbcl"],
  },
  {
    id: "strand", name: "Strandhaus", bpm: 122, swing: 0.08,
    chords: [at(50, MIN7), at(55, DOM), at(48, MAJ7), at(57, MIN7)],
    kick: "x...x...x...x...", snare: "....x.......x..o", hat: "..o...o...o...oo", open: "..x...x...x...x.", clap: true,
    bass: [[2, 0, 1.4], [5, 0, 0.8], [6, 12, 1.2], [10, 0, 1.4], [13, 7, 0.8], [14, 10, 1.2]],
    comp: { voice: "stab", at: [[0, 1.2], [3, 1.2], [6, 1.4], [11, 1.2], [14, 1]] },
    lead: { voice: "flute", notes: [[0, 81, 2], [3, 79, 2], [6, 77, 4], [12, 74, 3], [16, 77, 2], [19, 76, 2], [22, 74, 6], [32, 79, 2], [35, 76, 2], [38, 74, 4], [44, 72, 3], [48, 76, 2], [51, 74, 2], [54, 72, 2], [57, 69, 6]] },
    form: ["dc", "db", "dbc", "dbcl", "c", "dbcl", "dbcl", "db"],
  },
  {
    id: "nacht", name: "Nachtfahrt", bpm: 104, swing: 0,
    chords: [at(57, MIN), at(53, MAJ), at(48, MAJ), at(55, MAJ)],
    kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.o.", open: "..............x.",
    bass: [[0, 0, 1.7], [2, 0, 1.7], [4, 0, 1.7], [6, 0, 1.7], [8, 0, 1.7], [10, 0, 1.7], [12, 12, 1.7], [14, 0, 1.7]],
    comp: { voice: "keys", roll: true, at: [[0, 1], [2, 1], [4, 1], [6, 1], [8, 1], [10, 1], [12, 1], [14, 1]] },
    lead: { voice: "saw", notes: [[0, 76, 5], [6, 74, 1.7], [8, 72, 7], [16, 69, 5], [22, 72, 1.7], [24, 77, 7], [32, 76, 5], [38, 79, 1.7], [40, 76, 7], [48, 74, 7], [56, 71, 3.5], [60, 74, 3.5]] },
    form: ["c", "bc", "dbc", "dbcl", "dbcl", "bc", "dbcl", "db"],
  },
  {
    id: "reggae", name: "Hängematte", bpm: 78, swing: 0.16,
    chords: [at(55, MAJ), at(60, MAJ), at(50, MAJ), at(60, MAJ)],
    kick: "........x.......", snare: "........x.....o.", hat: "o.x.o.x.o.x.o.x.", open: "................",
    bass: [[0, 0, 3], [3, 7, 1.6], [6, 12, 2.6], [10, 7, 1.6], [12, 4, 3]],
    comp: { voice: "organ", at: [[4, 1.1], [12, 1.1], [6, 0.5], [14, 0.5]] },
    lead: { voice: "flute", notes: [[2, 74, 3], [6, 71, 3], [10, 74, 5], [18, 76, 3], [22, 79, 3], [26, 76, 5], [34, 74, 3], [38, 78, 3], [42, 81, 5], [50, 79, 3], [54, 76, 3], [58, 74, 5]] },
    form: ["dc", "dbc", "dbcl", "dbc", "db", "dbcl", "dbcl", "bc"],
  },
  {
    id: "welle", name: "Wellenreiter", bpm: 158, swing: 0,
    chords: [at(52, MIN), at(50, MAJ), at(48, MAJ), at(47, DOM)],
    kick: "x.....x.x.......", snare: "....x.x.....x...", hat: "x.x.x.x.x.x.x.x.", open: "................",
    bass: [[0, 0, 1.8], [2, 0, 1.8], [4, 7, 1.8], [6, 0, 1.8], [8, 0, 1.8], [10, 0, 1.8], [12, 7, 1.8], [14, 5, 1.8]],
    comp: { voice: "guitar", at: [[0, 1], [4, 1], [6, 1], [8, 1], [12, 1], [14, 1]] },
    lead: { voice: "guitar", notes: [[0, 64, 2], [2, 67, 2], [4, 71, 2], [6, 76, 6], [12, 74, 2], [14, 71, 2], [16, 69, 4], [20, 74, 4], [24, 78, 6], [32, 76, 2], [34, 72, 2], [36, 67, 2], [38, 72, 6], [44, 71, 2], [46, 67, 2], [48, 66, 4], [52, 63, 4], [56, 59, 8]] },
    form: ["d", "dbc", "dbcl", "dbcl", "bc", "dbcl", "dbcl", "dbc"],
  },
  {
    // The bridal chorus of 1850, first on the organ alone and then with the whole band
    id: "hochzeit", name: "Hochzeitsmarsch", bpm: 100, swing: 0.1,
    chords: [at(53, MAJ), at(53, MAJ), at(58, MAJ), at(48, DOM)],
    kick: "x.......x.x.....", snare: "....x.......x..o", hat: "x.o.x.o.x.o.x.o.", open: "..............x.",
    bass: [[0, 0, 3], [4, 7, 2], [8, 0, 3], [12, 7, 2], [14, 12, 1.4]],
    comp: { voice: "organ", at: [[0, 7], [8, 7]] },
    lead: { voice: "organ", notes: [[0, 72, 3.6], [4, 77, 2.8], [7, 77, 1], [8, 77, 7], [16, 72, 3.6], [20, 79, 2.8], [23, 76, 1], [24, 77, 7], [32, 72, 3.6], [36, 77, 2.8], [39, 82, 1], [40, 82, 5], [46, 81, 1.8], [48, 79, 3], [52, 77, 2], [54, 76, 1.8], [56, 77, 1.8], [58, 79, 5]] },
    form: ["cl", "bcl", "dbcl", "dbcl", "dbcl", "bc", "dbcl", "dbcl"],
  },
  {
    id: "kamin", name: "Kaminabend", bpm: 74, swing: 0.24,
    chords: [at(53, MAJ7), at(52, MIN7), at(50, MIN7), at(48, MAJ7)],
    kick: "x......ox.......", snare: "....o.......o...", hat: "o.o.o.o.o.o.o.o.", open: "................",
    bass: [[0, 0, 5], [7, 7, 1], [8, 12, 4], [13, 7, 2]],
    comp: { voice: "keys", at: [[0, 6], [7, 3], [11, 4]] },
    lead: { voice: "keys", notes: [[4, 81, 2], [6, 79, 2], [8, 76, 6], [20, 79, 2], [22, 76, 2], [24, 74, 6], [34, 72, 2], [36, 74, 2], [38, 77, 4], [44, 76, 4], [52, 71, 2], [54, 74, 2], [56, 76, 7]] },
    form: ["c", "dbc", "dbcl", "dbcl", "bc", "dbcl", "dbc", "cl"],
  },
  {
    id: "randstein", name: "Randstein", bpm: 172, swing: 0,
    chords: [at(52, MAJ), at(47, MAJ), at(49, MIN), at(45, MAJ)],
    kick: "x.....x.x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", open: "................",
    bass: [[0, 0, 1.7], [2, 0, 1.7], [4, 0, 1.7], [6, 0, 1.7], [8, 0, 1.7], [10, 0, 1.7], [12, 0, 1.7], [14, 0, 1.7]],
    comp: { voice: "guitar", at: [[0, 1.2], [2, 1], [4, 1.2], [6, 1], [8, 1.2], [10, 1], [12, 1.2], [14, 1]] },
    lead: { voice: "guitar", notes: [[0, 71, 2], [2, 76, 4], [6, 80, 4], [10, 78, 2], [12, 76, 4], [16, 75, 4], [20, 78, 4], [24, 83, 6], [30, 81, 2], [32, 80, 4], [36, 76, 4], [40, 73, 4], [44, 76, 4], [48, 73, 3], [51, 76, 3], [54, 81, 4], [58, 80, 2], [60, 78, 4]] },
    form: ["bc", "dbc", "dbcl", "dbcl", "db", "dbcl", "bc", "dbcl"],
  },
  {
    id: "pulver", name: "Pulverschnee", bpm: 128, swing: 0,
    chords: [at(46, MAJ), at(53, MAJ), at(48, MAJ), at(50, MIN)],
    kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.oo", open: "..x...x...x...x.", clap: true,
    bass: [[2, 0, 1.4], [4, 0, 0.8], [6, 12, 1.4], [10, 0, 1.4], [12, 0, 0.8], [14, 7, 1.4]],
    comp: { voice: "keys", roll: true, at: [[0, 1], [2, 1], [4, 1], [6, 1], [8, 1], [10, 1], [12, 1], [14, 1]] },
    lead: { voice: "saw", notes: [[0, 74, 6], [6, 77, 4], [10, 81, 6], [16, 84, 6], [22, 81, 4], [26, 77, 6], [32, 79, 6], [38, 76, 4], [42, 79, 6], [48, 81, 6], [54, 77, 4], [58, 74, 6]] },
    form: ["c", "bc", "dbc", "dbcl", "dbcl", "c", "dbcl", "dbcl"],
  },
  {
    id: "heckwelle", name: "Heckwelle", bpm: 102, swing: 0.12,
    chords: [at(52, MIN7), at(55, MAJ7), at(57, DOM), at(47, DOM)],
    kick: "x..x..x...x..o..", snare: "....x..o.o..x...", hat: "x.x.x.xox.x.x.xo", open: "..............x.",
    bass: [[0, 0, 1.6], [3, 0, 0.7], [4, 12, 1], [6, 10, 1.4], [10, 0, 1.2], [11, 7, 0.7], [14, 10, 1.4]],
    comp: { voice: "guitar", at: [[2, 0.5], [3, 0.4], [6, 0.6], [9, 0.4], [10, 0.6], [14, 0.5], [15, 0.4]] },
    lead: { voice: "organ", notes: [[0, 76, 2], [2, 79, 1], [3, 81, 3], [6, 79, 2], [8, 76, 4], [12, 74, 2], [14, 71, 2], [16, 74, 4], [20, 71, 2], [22, 74, 2], [24, 79, 6], [30, 78, 2], [32, 76, 3], [35, 73, 3], [38, 76, 2], [40, 79, 6], [46, 76, 2], [48, 75, 3], [51, 78, 3], [54, 81, 4], [58, 78, 2], [60, 75, 4]] },
    form: ["db", "dbc", "dbcl", "dbcl", "bc", "dbcl", "dbc", "dbcl"],
  },
  {
    id: "vollgas", name: "Vollgas", bpm: 146, swing: 0,
    chords: [at(45, MIN), at(48, MAJ), at(50, MAJ), at(52, DOM)],
    kick: "x..x..x.x..x....", snare: "....x.......x..o", hat: "x.x.x.x.x.x.x.x.", open: "................",
    bass: [[0, 0, 1.7], [2, 0, 1.7], [4, 0, 1.7], [6, 0, 1.7], [8, 0, 1.7], [10, 0, 1.7], [12, 0, 1.7], [14, 0, 1.7]],
    comp: { voice: "guitar", at: [[0, 2.4], [3, 2.2], [6, 1.4], [8, 2.4], [11, 2.2], [14, 1.4]] },
    lead: { voice: "guitar", notes: [[0, 69, 3], [3, 72, 3], [6, 74, 2], [8, 76, 6], [14, 74, 2], [16, 72, 3], [19, 76, 3], [22, 79, 2], [24, 76, 8], [32, 78, 3], [35, 81, 3], [38, 78, 2], [40, 74, 6], [46, 76, 2], [48, 76, 3], [51, 80, 3], [54, 83, 4], [58, 80, 3], [61, 76, 3]] },
    form: ["c", "bc", "dbc", "dbcl", "dbcl", "db", "dbcl", "dbcl"],
  },
  {
    id: "bahnsteig", name: "Gleis 3", bpm: 112, swing: 0.3,
    chords: [at(55, MAJ), at(60, MAJ), at(55, MAJ), at(50, DOM)],
    kick: "x.......x.......", snare: "..o.x.o...o.x.oo", hat: "x.o.x.o.x.o.x.o.", open: "................",
    bass: [[0, 0, 3], [4, 7, 2], [8, 0, 3], [12, 7, 2]],
    comp: { voice: "guitar", at: [[2, 0.8], [6, 0.8], [10, 0.8], [14, 0.8]] },
    lead: { voice: "guitar", notes: [[0, 74, 2], [2, 71, 2], [4, 74, 2], [6, 79, 4], [10, 76, 2], [12, 74, 4], [16, 76, 2], [18, 79, 2], [20, 84, 4], [24, 79, 4], [28, 76, 4], [32, 74, 2], [34, 76, 2], [36, 79, 4], [40, 83, 4], [44, 79, 4], [48, 78, 2], [50, 81, 2], [52, 78, 2], [54, 74, 4], [58, 72, 2], [60, 69, 4]] },
    form: ["dc", "dbc", "dbcl", "dbcl", "dbc", "dbcl", "bc", "dbcl"],
  },
  {
    id: "rueckenwind", name: "Rückenwind", bpm: 88, swing: 0,
    chords: [at(53, MAJ7), at(55, MAJ), at(52, MIN7), at(57, MIN)],
    kick: "x.......x.......", snare: "........o.......", hat: "o.o.o.o.o.o.o.o.", open: "................",
    bass: [[0, 0, 7], [8, 7, 4], [12, 12, 3]],
    comp: { voice: "keys", roll: true, at: [[0, 1.6], [2, 1.6], [4, 1.6], [6, 1.6], [8, 1.6], [10, 1.6], [12, 1.6], [14, 1.6]] },
    lead: { voice: "flute", notes: [[0, 81, 8], [8, 84, 4], [12, 76, 4], [16, 74, 8], [24, 79, 8], [32, 83, 6], [38, 79, 4], [42, 76, 6], [48, 72, 4], [52, 76, 4], [56, 81, 8]] },
    form: ["c", "bc", "bcl", "dbcl", "dbcl", "bc", "dbcl", "cl"],
  },
  {
    id: "tiefblau", name: "Tiefblau", bpm: 66, swing: 0,
    chords: [at(50, MAJ7), at(47, MIN7), at(55, MAJ7), at(57, DOM)],
    kick: "x...............", snare: "................", hat: "....o.......o...", open: "................",
    bass: [[0, 0, 10], [12, 7, 4]],
    comp: { voice: "keys", at: [[0, 9], [6, 6], [10, 5]] },
    lead: { voice: "flute", notes: [[0, 78, 8], [10, 81, 6], [16, 74, 10], [28, 73, 4], [32, 71, 6], [38, 74, 4], [42, 78, 6], [48, 76, 8], [58, 73, 6]] },
    form: ["c", "bc", "bcl", "dbc", "dbcl", "c", "bcl", "bc"],
  },
  {
    id: "zuckerwatte", name: "Zuckerwatte", bpm: 126, swing: 0.1,
    chords: [at(53, MAJ), at(48, DOM), at(46, MAJ), at(48, DOM)],
    kick: "x...x...x...x...", snare: "..o...o...o...oo", hat: "x...x...x...x...", open: "................",
    bass: [[0, 0, 2], [4, 7, 2], [8, 0, 2], [12, 7, 2]],
    comp: { voice: "organ", at: [[2, 1], [6, 1], [10, 1], [14, 1]] },
    lead: { voice: "organ", notes: [[0, 77, 2], [2, 81, 2], [4, 84, 3], [7, 82, 1], [8, 81, 4], [12, 77, 4], [16, 79, 2], [18, 82, 2], [20, 84, 3], [23, 82, 1], [24, 79, 4], [28, 76, 4], [32, 77, 2], [34, 82, 2], [36, 86, 3], [39, 84, 1], [40, 82, 4], [44, 77, 4], [48, 79, 2], [50, 76, 2], [52, 79, 2], [54, 82, 2], [56, 84, 8]] },
    form: ["dc", "dbcl", "dbcl", "dbc", "dbcl", "bcl", "dbcl", "dbcl"],
  },
];

export const barSeconds = (song: number): number => 240 / SONGS[song]!.bpm;
/** One time through, in seconds. */
export const songSeconds = (song: number): number => barSeconds(song) * 4 * SONGS[song]!.form.length;

const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Plays one song at a time, a little ahead of the clock. */
export class Jukebox {
  /** A fresh one for every record: the old one takes what was laid out ahead with it. */
  private out: GainNode;
  private readonly tone: BiquadFilterNode;
  private song = -1;
  /** Context time of bar 0. */
  private zero = 0;
  private bar = 0;

  constructor(private readonly ctx: BaseAudioContext, into: AudioNode, wet: AudioNode, private readonly noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 15000;
    this.out.connect(this.tone).connect(into);
    const room = ctx.createGain();
    room.gain.value = 0.12;
    this.tone.connect(room).connect(wet);
  }

  get playing(): boolean { return this.song >= 0; }

  /** `since` = seconds the song has been running already. */
  play(song: number, since: number): void {
    const now = this.ctx.currentTime;
    if (song === this.song && Math.abs(now - this.zero - since) < 0.35) return;
    const old = this.out;
    old.gain.setTargetAtTime(0, now, 0.08);
    if (typeof window !== "undefined") window.setTimeout(() => old.disconnect(), 2500);
    this.song = -1;
    if (song < 0 || !SONGS[song]) return;
    this.out = this.ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(this.tone);
    this.song = song;
    this.zero = now - since;
    this.bar = Math.max(0, Math.ceil(since / barSeconds(song)));
    this.out.gain.setTargetAtTime(this.loud, now, 0.2);
  }

  private loud = 0.8;
  /** Louder and clearer close by; from the next room mostly the bass comes through. */
  level(loud: number, clear: number): void {
    this.loud = loud;
    if (this.song < 0) return;
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(loud, now, 0.25);
    this.tone.frequency.setTargetAtTime(500 + 14500 * clear * clear, now, 0.25);
  }

  /** Lays out the bars that start before `until`. */
  schedule(until: number): void {
    if (this.song < 0) return;
    const long = barSeconds(this.song);
    const now = this.ctx.currentTime;
    while (this.zero + this.bar * long < until) {
      const start = this.zero + this.bar * long;
      if (start > now - 0.05) this.lay(SONGS[this.song]!, this.bar, Math.max(now, start));
      this.bar += 1;
    }
  }

  private lay(song: Score, bar: number, start: number): void {
    const six = 60 / song.bpm / 4;
    const time = (step: number): number => start + (Math.floor(step / 2) * 2 + (step % 2) * (1 + song.swing)) * six;
    const part = song.form[Math.floor(bar / 4) % song.form.length]!;
    const chord = song.chords[bar % song.chords.length]!;
    if (part.includes("d")) {
      const fill = bar % 8 === 7;
      for (let i = 0; i < 16; i += 1) {
        const hit = (line: string): number => (line[i] === "x" ? 1 : line[i] === "o" ? 0.5 : 0);
        if (hit(song.kick)) this.kick(time(i), hit(song.kick));
        const snare = Math.max(hit(song.snare), fill && i > 11 ? 0.45 + (i - 12) * 0.12 : 0);
        if (snare) this.snare(time(i), snare, song.clap === true);
        if (hit(song.open)) this.hat(time(i), 0.55, 0.16);
        else if (hit(song.hat)) this.hat(time(i), hit(song.hat) * 0.6, 0.035);
      }
    }
    if (part.includes("b")) for (const [step, up, length] of song.bass) this.bass(time(step), chord[0]! - 12 + up, length * six);
    if (part.includes("c")) {
      song.comp.at.forEach(([step, length], i) => {
        if (song.comp.roll) this.note(song.comp.voice, time(step), chord[[0, 1, 2, 3, 2, 1, 2, 3][i % 8]!]! + 12, length * six, 0.12);
        else for (const midi of chord) this.note(song.comp.voice, time(step), midi + (midi < 58 ? 12 : 0), length * six, 0.075);
      });
      if (song.comp.roll) for (const midi of chord.slice(0, 3)) this.note("organ", start, midi, six * 15, 0.05);
    }
    if (part.includes("l")) for (const [step, midi, length] of song.lead.notes) if (Math.floor(step / 16) === bar % 4) this.note(song.lead.voice, time(step % 16), midi, length * six, 0.17);
  }

  private env(from: number, peak: number, attack: number, hold: number, fade: number): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, from);
    gain.gain.linearRampToValueAtTime(peak, from + attack);
    gain.gain.setValueAtTime(peak, from + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, from + attack + hold + fade);
    gain.connect(this.out);
    return gain;
  }
  private osc(type: OscillatorType, freq: number, from: number, until: number, into: AudioNode, detune = 0): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(into);
    osc.start(from);
    osc.stop(until);
    return osc;
  }
  private hiss(from: number, length: number, type: BiquadFilterType, freq: number, q: number, into: AudioNode): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    source.connect(filter).connect(into);
    source.start(from, (from * 7.3) % 2, length);
  }

  private kick(t: number, v: number): void {
    const osc = this.osc("sine", 130, t, t + 0.4, this.env(t, 0.75 * v, 0.003, 0.03, 0.3));
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.11);
  }
  private snare(t: number, v: number, clap: boolean): void {
    if (clap) for (const [late, loud] of [[0, 0.2], [0.012, 0.16], [0.026, 0.24]] as const) this.hiss(t + late, 0.2, "bandpass", 1350, 1.1, this.env(t + late, loud * v, 0.001, 0, late === 0.026 ? 0.16 : 0.02));
    this.hiss(t, 0.22, "highpass", 1900, 0.5, this.env(t, 0.17 * v, 0.001, 0.01, 0.13));
    this.osc("triangle", 185, t, t + 0.14, this.env(t, 0.22 * v, 0.001, 0, 0.09)).frequency.exponentialRampToValueAtTime(130, t + 0.1);
  }
  private hat(t: number, v: number, fade: number): void {
    this.hiss(t, fade + 0.03, "highpass", 8200, 0.4, this.env(t, 0.13 * v, 0.001, 0, fade));
  }
  private bass(t: number, midi: number, length: number): void {
    const gain = this.env(t, 0.3, 0.006, Math.max(0.02, length * 0.7), Math.max(0.05, length * 0.35));
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(240, t + Math.min(0.3, length + 0.08));
    filter.connect(gain);
    const end = t + length * 1.1 + 0.1;
    this.osc("sawtooth", hertz(midi), t, end, filter);
    this.osc("sine", hertz(midi), t, end, gain);
  }

  private note(voice: SongVoice, t: number, midi: number, length: number, loud: number): void {
    const f = hertz(midi);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    if (voice === "keys") {
      // Electric piano: a bell that hurries away and a round tone that stays
      const end = t + length + 0.6;
      this.osc("sine", f, t, end, this.env(t, loud, 0.004, length * 0.15, length * 0.85 + 0.4));
      this.osc("triangle", f, t, end, this.env(t, loud * 0.35, 0.004, 0, length * 0.5 + 0.2), 4);
      this.osc("sine", f * 4, t, t + 0.25, this.env(t, loud * 0.22, 0.002, 0, 0.18));
      return;
    }
    if (voice === "guitar") {
      // Plucked, with the shiver of an old amplifier
      const fade = Math.max(0.09, length * 1.25);
      const gain = this.env(t, loud * 0.8, 0.002, 0, fade + 0.12);
      filter.frequency.setValueAtTime(3600, t);
      filter.frequency.exponentialRampToValueAtTime(700, t + fade);
      filter.connect(gain);
      this.osc("sawtooth", f, t, t + fade + 0.2, filter);
      this.osc("square", f, t, t + fade + 0.2, filter, 6);
      return;
    }
    if (voice === "stab") {
      const gain = this.env(t, loud * 0.62, 0.004, length * 0.5, 0.12);
      filter.frequency.setValueAtTime(2900, t);
      filter.frequency.exponentialRampToValueAtTime(650, t + length + 0.1);
      filter.connect(gain);
      for (const detune of [-9, 8]) this.osc("sawtooth", f, t, t + length + 0.2, filter, detune);
      return;
    }
    const end = t + length + 0.2;
    if (voice === "organ") {
      const gain = this.env(t, loud * 0.6, 0.012, Math.max(0.03, length - 0.03), 0.07);
      for (const [times, share] of [[1, 1], [2, 0.5], [3, 0.22]] as const) {
        const pipe = this.ctx.createGain();
        pipe.gain.value = share;
        pipe.connect(gain);
        this.osc("sine", f * times, t, end, pipe);
      }
      return;
    }
    // Singing voices: the tone starts to swing after a moment
    const gain = this.env(t, loud * (voice === "saw" ? 0.5 : 0.9), voice === "saw" ? 0.02 : 0.045, Math.max(0.03, length * 0.8), 0.13);
    filter.frequency.value = voice === "saw" ? 2600 : 2200;
    filter.connect(gain);
    const wave = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    wave.frequency.value = 5.4;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(voice === "saw" ? 9 : 14, t + 0.4);
    wave.connect(depth);
    wave.start(t);
    wave.stop(end);
    for (const [type, detune] of voice === "saw" ? ([["sawtooth", -7], ["sawtooth", 7]] as const) : ([["triangle", 0]] as const)) depth.connect(this.osc(type, f, t, end, filter, detune).detune);
  }
}
