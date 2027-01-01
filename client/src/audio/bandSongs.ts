/** The songs of the sports: surf rock, punk, hip-hop and electronic. All tunes are our own. How they sound: band.ts. */
import type { BandPart, BandScore } from "./band.ts";

export interface BandSong {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  /** One entry for every four bars. */
  form: readonly string[];
  band: BandScore;
}

const ROCK_HAT = "x.x.x.x.x.x.x.x.";
const surfBeat = { kick: "x.......x.x.....", snare: "....x.x.....x...", hat: "r.r.r.r.r.r.r.r." } as const;
const punkBeat = { kick: "x.....x.x.x.....", snare: "....x.......x...", hat: ROCK_HAT } as const;
const fastBeat = { kick: "x...x...x...x.x.", snare: "..x...x...x...x.", hat: "x...x...x...x..." } as const;
const halfBeat = { kick: "x.....x.........x.....x...x.....", snare: "........x.......", hat: "o...o...o...o..." } as const;
const boomBap = { kick: "x......x..x.....x..x...x..x.....", snare: "....x.......x..o....x..o....x...", hat: "x.x.x.x.x.xxx.x.x.x.x.x.x.x.x.o." } as const;
const fourFloor = { kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.ox" } as const;
const rollers = { kick: "x.........x.....x.....x...x.....", snare: "....x.......x..o....x..o....x...", hat: "x.x.x.x.x.x.x.xx" } as const;

const part = (value: BandPart): BandPart => value;

export const BAND_SONGS: Readonly<Record<string, BandSong>> = {
  // ------------------------------------------------------------ surf rock
  welle: {
    id: "welle", name: "Wellenreiter", bpm: 164, swing: 0,
    form: ["I", "A-k", "A", "B", "A", "C", "B", "A-l", "B", "C", "A", "B", "B"],
    band: {
      kit: "rock", bass: "pick", guitar: "strum",
      parts: {
        I: part({ chords: ["Em", "Em", "G", "B7"], kick: "x...x...x...x...", snare: "................", hat: "................", tom: "l.l.m.l.l.l.h.m.", bass: "r.r.r.r.r.r.r.r.", lead: { voice: "twang", tremolo: true, loud: 0.8, notes: [[0, 64, 16], [16, 64, 16], [32, 67, 16], [48, 71, 8], [56, 66, 8]] } }),
        A: part({ chords: ["Em", "Em", "Am", "B7"], ...surfBeat, crash: true, bass: "r.r.f.r.r.r.f.o.", gtr: "X...x.x.X...x.x.", lead: { voice: "twang", notes: [[0, 64, 2], [2, 67, 2], [4, 71, 2], [6, 76, 4], [10, 75, 2], [12, 76, 4], [16, 79, 3], [19, 78, 3], [22, 76, 6], [28, 71, 4], [32, 72, 2], [34, 76, 2], [36, 81, 6], [42, 79, 2], [44, 76, 4], [48, 78, 3], [51, 75, 3], [54, 71, 6], [60, 66, 2], [62, 71, 2]] } }),
        B: part({ chords: ["C", "D", "Em", "B7"], ...surfBeat, hat: "o...o...o...o...", crash: true, bass: "r.r.r.f.r.r.o.f.", gtr: "X.x.X.x.X.x.X.x.", lead: { voice: "twang", loud: 1.1, notes: [[0, 79, 6], [6, 76, 2], [8, 72, 8], [16, 81, 6], [22, 78, 2], [24, 74, 8], [32, 83, 4], [36, 79, 4], [40, 76, 4], [44, 79, 4], [48, 78, 8], [56, 75, 4], [60, 71, 4]] } }),
        C: part({ chords: ["Am", "G", "F", "B7"], kick: "x...x...x...x...", snare: "....x.......x...", hat: "................", tom: "l.......m...h...", bass: "r.r.r.r.o.r.f.r.", gtr: "m.m.m.m.m.m.m.m.", lead: { voice: "twang", tremolo: true, notes: [[0, 81, 8], [8, 84, 8], [16, 79, 8], [24, 83, 8], [32, 77, 8], [40, 81, 8], [48, 78, 8], [56, 75, 8]] } }),
      },
    },
  },
  riffkante: {
    id: "riffkante", name: "Riffkante", bpm: 184, swing: 0,
    form: ["I", "A-l", "A", "B", "A", "B", "C", "C", "A-l", "A", "B", "B", "I", "B"],
    band: {
      kit: "rock", bass: "pick", guitar: "crunch",
      parts: {
        I: part({ chords: ["Am", "Am", "F", "E"], kick: "x.......x.......", snare: "................", hat: "................", tom: "l..ll.m.l..lm.h.", bass: "r---r---r---r-f-", lead: { voice: "twang", tremolo: true, notes: [[0, 69, 16], [16, 72, 16], [32, 77, 16], [48, 76, 8], [56, 80, 8]] } }),
        A: part({ chords: ["Am", "G", "F", "E"], ...fastBeat, crash: true, bass: "r.r.r.r.r.r.r.r.", gtr: "X-m.m.x-m.m.x-m.", lead: { voice: "twang", notes: [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 71, 2], [14, 72, 2], [16, 74, 4], [20, 71, 4], [24, 67, 8], [32, 69, 2], [34, 72, 2], [36, 77, 4], [40, 76, 2], [42, 74, 2], [44, 72, 2], [46, 74, 2], [48, 76, 4], [52, 80, 4], [56, 83, 8]] } }),
        B: part({ chords: ["F", "G", "Am", "Am"], ...punkBeat, hat: "o...o...o...o...", crash: true, bass: "r.r.f.r.o.r.f.r.", gtr: "X---X---X---X-x-", lead: { voice: "solo", notes: [[0, 81, 6], [6, 79, 2], [8, 77, 4], [12, 76, 4], [16, 79, 6], [22, 77, 2], [24, 74, 8], [32, 76, 3], [35, 81, 3], [38, 84, 6], [44, 83, 4], [48, 81, 8], [56, 76, 8]] } }),
        C: part({ chords: ["Dm", "Am", "Dm", "E"], ...halfBeat, bass: "r-----r---f-r---", gtr: "X---------------", lead: { voice: "twang", notes: [[0, 77, 6], [6, 76, 2], [8, 74, 8], [16, 72, 4], [20, 76, 4], [24, 69, 8], [32, 77, 4], [36, 81, 4], [40, 77, 4], [44, 74, 4], [48, 76, 8], [56, 80, 8]] } }),
      },
    },
  },
  // ------------------------------------------------------------ punk and hard rock
  randstein: {
    id: "randstein", name: "Randstein", bpm: 178, swing: 0,
    form: ["A-dbl", "A-l", "A", "B", "A", "B", "C", "C", "S", "B", "A-l", "A", "B", "B"],
    band: {
      kit: "rock", bass: "pick", guitar: "crunch",
      parts: {
        A: part({ chords: ["E", "B", "C#m", "A"], ...punkBeat, crash: true, bass: "r.r.r.r.r.r.r.r.", gtr: "X-m.m.x-m.m.x-m.", lead: { voice: "solo", loud: 0.9, notes: [[0, 71, 2], [2, 76, 4], [6, 80, 4], [10, 78, 2], [12, 76, 4], [16, 75, 4], [20, 78, 4], [24, 83, 6], [30, 81, 2], [32, 80, 4], [36, 76, 4], [40, 73, 4], [44, 76, 4], [48, 73, 3], [51, 76, 3], [54, 81, 4], [58, 80, 2], [60, 78, 4]] } }),
        B: part({ chords: ["A", "B", "E", "C#m"], ...punkBeat, hat: "o...o...o...o...", crash: true, bass: "r.r.r.f.r.r.o.f.", gtr: "X---X---X-x-X-x-", lead: { voice: "solo", notes: [[0, 81, 6], [6, 80, 2], [8, 76, 4], [12, 73, 4], [16, 78, 6], [22, 76, 2], [24, 75, 4], [28, 71, 4], [32, 76, 3], [35, 80, 3], [38, 83, 6], [44, 80, 4], [48, 80, 4], [52, 76, 4], [56, 73, 8]] } }),
        C: part({ chords: ["F#m", "A", "C#m", "B"], ...halfBeat, crash: true, bass: "r---------r-f---", gtr: "X---------X-----", lead: { voice: "clean", loud: 1.5, notes: [[0, 73, 2], [2, 78, 2], [4, 81, 4], [10, 80, 2], [12, 78, 4], [16, 76, 2], [18, 81, 2], [20, 85, 6], [28, 83, 4], [32, 80, 2], [34, 85, 2], [36, 88, 4], [42, 85, 2], [44, 83, 4], [48, 83, 8], [56, 78, 8]] } }),
        S: part({ chords: ["A", "A", "B", "B"], kick: "x...x...x...x...", snare: "x.x.x.x.x.x.x.x.", hat: "................", bass: "r.r.r.r.r.r.r.r.", gtr: "m.m.m.m.m.m.m.m.", rise: true }),
      },
    },
  },
  halfpipe: {
    id: "halfpipe", name: "Halfpipe", bpm: 192, swing: 0,
    form: ["A-b", "A-l", "A", "B", "A", "B", "C", "C-g", "B", "A", "B", "B", "A"],
    band: {
      kit: "rock", bass: "pick", guitar: "crunch",
      parts: {
        A: part({ chords: ["G", "D", "Em", "C"], ...fastBeat, crash: true, bass: "r.r.r.r.f.r.t.r.", gtr: "X-x-m.m.X-x-m.m.", lead: { voice: "solo", loud: 0.9, notes: [[0, 74, 2], [2, 79, 2], [4, 83, 4], [8, 81, 2], [10, 79, 2], [12, 74, 4], [16, 78, 4], [20, 81, 4], [24, 74, 8], [32, 76, 2], [34, 79, 2], [36, 83, 4], [40, 81, 4], [44, 79, 4], [48, 76, 4], [52, 79, 4], [56, 84, 6], [62, 83, 2]] } }),
        B: part({ chords: ["C", "D", "G", "Em"], ...punkBeat, hat: "o...o...o...o...", crash: true, bass: "r.r.f.r.o.r.f.r.", gtr: "X---X---X---x-x-", lead: { voice: "solo", notes: [[0, 84, 4], [4, 83, 4], [8, 79, 8], [16, 81, 4], [20, 78, 4], [24, 74, 8], [32, 83, 3], [35, 81, 3], [38, 79, 6], [44, 74, 4], [48, 76, 4], [52, 79, 4], [56, 83, 8]] } }),
        C: part({ chords: ["Em", "C", "G", "D"], kick: "x.....x...x.....", snare: "........x.......", hat: "r...r...r...r...", bass: "r.r.r.r.r.r.f.r.", gtr: "X---------------", lead: { voice: "twang", notes: [[0, 71, 2], [2, 76, 2], [4, 79, 4], [8, 76, 2], [10, 71, 2], [12, 67, 4], [16, 72, 2], [18, 76, 2], [20, 79, 4], [24, 76, 8], [32, 74, 2], [34, 79, 2], [36, 83, 4], [40, 79, 2], [42, 74, 2], [44, 71, 4], [48, 78, 4], [52, 81, 4], [56, 86, 8]] } }),
      },
    },
  },
  vollgas: {
    id: "vollgas", name: "Vollgas", bpm: 148, swing: 0,
    form: ["R-dbl", "R-l", "R", "R", "B", "R-l", "R", "B", "C", "S", "B", "B", "R"],
    band: {
      kit: "rock", bass: "pick", guitar: "crunch",
      parts: {
        R: part({ chords: ["Am", "C", "D", "E"], kick: "x..x..x.x..x..x.", snare: "....x.......x...", hat: "o...o...o...o...", crash: true, bass: "r--r--r-r--r--r-", gtr: "X--X--mmX--X--mm", lead: { voice: "solo", notes: [[0, 69, 3], [3, 72, 3], [6, 74, 2], [8, 76, 6], [14, 74, 2], [16, 72, 3], [19, 76, 3], [22, 79, 2], [24, 76, 8], [32, 78, 3], [35, 81, 3], [38, 78, 2], [40, 74, 6], [46, 76, 2], [48, 76, 3], [51, 80, 3], [54, 83, 4], [58, 80, 3], [61, 76, 3]] } }),
        B: part({ chords: ["F", "G", "Am", "Am"], kick: "x.....x.x.......", snare: "....x.......x...", hat: "r.r.r.r.r.r.r.r.", crash: true, bass: "r.r.r.r.r.r.f.o.", gtr: "X-------X-----x-", lead: { voice: "solo", notes: [[0, 84, 6], [6, 81, 2], [8, 77, 8], [16, 83, 6], [22, 79, 2], [24, 74, 8], [32, 81, 4], [36, 84, 4], [40, 88, 8], [48, 86, 2], [50, 84, 2], [52, 81, 12]] } }),
        C: part({ chords: ["Am", "Am", "G", "F"], kick: "x...x...x...x...", snare: "................", hat: "x.x.x.x.x.x.x.x.", bass: "r.rrr.r.s.rrf.r.", gtr: "................" }),
        S: part({ chords: ["Dm", "Dm", "E", "E"], kick: "x...x...x...x...", snare: "x...x...x.x.xxxx", hat: "................", bass: "r.r.r.r.r.r.r.r.", gtr: "m.m.m.m.m.m.X-X-", rise: true }),
      },
    },
  },
  // ------------------------------------------------------------ rock meets big beat
  staubwolke: {
    id: "staubwolke", name: "Staubwolke", bpm: 128, swing: 0.06,
    form: ["A-gl", "A-l", "A", "B", "A", "C", "S", "B", "B", "A-l", "A", "B"],
    band: {
      kit: "hop", bass: "synth", guitar: "crunch",
      parts: {
        A: part({ chords: ["Em", "Em", "G", "A"], kick: "x..x......x..x..x..x....x.x.....", snare: "....x..o.o..x..o....x..o.o..x.x.", hat: "x.x.x.x.x.x.x.ox", bass: "r.rr.orr.r.s.rf.", gtr: "X-..m.x-..m.x-m.", lead: { voice: "brass", loud: 1.2, notes: [[0, 76, 1], [3, 76, 1], [6, 79, 2], [10, 76, 2], [16, 76, 1], [19, 74, 1], [22, 71, 4], [32, 74, 1], [35, 74, 1], [38, 79, 2], [42, 83, 3], [48, 81, 2], [51, 79, 1], [54, 76, 6]] } }),
        B: part({ chords: ["C", "D", "Em", "Em"], kick: "x...x...x...x...", snare: "....x.......x..o", hat: "x.o.x.o.x.o.x.oo", crash: true, bass: "r.rro.r.r.rro.f.", gtr: "X-----X-X-----X-", lead: { voice: "solo", loud: 1.1, notes: [[0, 79, 6], [6, 76, 2], [8, 84, 8], [16, 81, 6], [22, 78, 2], [24, 86, 8], [32, 83, 4], [36, 79, 4], [40, 76, 8], [48, 79, 3], [51, 78, 3], [54, 74, 2], [56, 76, 8]] } }),
        C: part({ chords: ["Am", "G", "C", "B7"], kick: "x.........x.....", snare: "........x.......", hat: "x...x...x...x...", bass: "r-------r---f---", keys: { voice: "rhodes", line: "X-----x---x-----" }, lead: { voice: "clean", loud: 1.4, notes: [[2, 76, 2], [4, 81, 2], [6, 84, 6], [18, 79, 2], [20, 83, 2], [22, 86, 6], [34, 79, 2], [36, 84, 2], [38, 88, 6], [48, 87, 6], [56, 83, 8]] } }),
        S: part({ chords: ["Em"], kick: "x...x...x...x...", snare: "x...x...x...x...x.x.x.x.xxxxxxxx", hat: "................", bass: "rrrrrrrrrrrrrrrr", rise: true }),
      },
    },
  },
  // ------------------------------------------------------------ hip-hop
  heckwelle: {
    id: "heckwelle", name: "Heckwelle", bpm: 96, swing: 0.2,
    form: ["A-dbl", "A-l", "A", "B", "A", "A-k", "B", "A", "B", "A"],
    band: {
      kit: "hop", bass: "pick", guitar: "strum", dust: true,
      parts: {
        A: part({ chords: ["Em7", "Am7", "Cmaj7", "B7"], ...boomBap, bass: "r--r..o-..s-r.f.", gtr: "..m...x...m...xm", keys: { voice: "rhodes", line: "X-----x---..x---" }, lead: { voice: "brass", loud: 1.1, notes: [[0, 71, 2], [3, 74, 1], [4, 76, 4], [10, 74, 2], [12, 71, 3], [16, 72, 2], [19, 76, 1], [20, 79, 4], [26, 76, 2], [28, 72, 3], [32, 76, 2], [35, 74, 1], [36, 71, 4], [42, 67, 2], [44, 71, 3], [48, 75, 3], [52, 78, 3], [56, 81, 6]] } }),
        B: part({ chords: ["Cmaj7", "D", "Em7", "Em7"], ...boomBap, hat: "x.x.o.x.x.x.o.x.", crash: true, bass: "r..r..f.o..o.sr.", gtr: "x.m.x.m.x.m.x.mx", keys: { voice: "rhodes", line: "X---------x-----" }, lead: { voice: "clean", loud: 1.7, notes: [[2, 79, 1], [3, 76, 1], [4, 74, 2], [6, 71, 4], [18, 81, 1], [19, 78, 1], [20, 74, 2], [22, 69, 4], [32, 71, 2], [34, 74, 2], [36, 76, 3], [39, 79, 1], [40, 81, 6], [50, 79, 1], [51, 76, 1], [52, 74, 2], [54, 76, 6]] } }),
      },
    },
  },
  hinterhof: {
    id: "hinterhof", name: "Hinterhof", bpm: 88, swing: 0.24,
    form: ["A-db", "A-l", "A", "B", "A", "B-l", "B", "A", "B"],
    band: {
      kit: "hop", bass: "sub", guitar: "strum", dust: true,
      parts: {
        A: part({ chords: ["Dm7", "Gm7", "Bbmaj7", "A7"], kick: "x..x...x..x.....x..x..x...x...x.", snare: "....x.......x.......x.......x..o", hat: "x.x.x.xxx.x.x.x.x.x.x.x.x.xxx.x.", bass: "r-----r---f-r---", keys: { voice: "rhodes", line: "X--x--x-----x---" }, lead: { voice: "flute", notes: [[0, 74, 3], [3, 77, 1], [4, 81, 4], [8, 79, 2], [10, 77, 2], [12, 74, 4], [16, 70, 3], [19, 74, 1], [20, 79, 4], [24, 77, 2], [26, 74, 2], [28, 70, 4], [32, 74, 2], [34, 77, 2], [36, 82, 4], [42, 81, 2], [44, 77, 4], [48, 76, 3], [51, 79, 1], [52, 85, 4], [56, 82, 2], [58, 79, 2], [60, 76, 4]] } }),
        B: part({ chords: ["Gm7", "C", "F", "A7"], kick: "x.....x...x..x..", snare: "....x..o....x...", hat: "xxx.x.xxx.x.xxx.", crash: true, bass: "r---r-----o-f---", keys: { voice: "rhodes", line: "X-------x---x-x-" }, lead: { voice: "brass", loud: 1.2, notes: [[0, 74, 1], [2, 74, 1], [4, 79, 4], [10, 77, 2], [16, 76, 1], [18, 76, 1], [20, 79, 4], [26, 76, 2], [32, 77, 1], [34, 77, 1], [36, 81, 4], [42, 84, 3], [48, 81, 2], [50, 79, 2], [52, 76, 4], [58, 73, 4]] } }),
      },
    },
  },
  // ------------------------------------------------------------ electronic
  pulver: {
    id: "pulver", name: "Pulverschnee", bpm: 126, swing: 0,
    form: ["I-d", "I", "S", "D", "D", "A-l", "A", "S", "D", "D", "I-d", "S", "D"],
    band: {
      kit: "club", bass: "synth", guitar: "strum", pump: true,
      parts: {
        I: part({ chords: ["Bb", "F", "Gm", "Eb"], kick: "x...x...x...x...", snare: "................", hat: "..x...x...x...x.", arp: { voice: "pluck", line: "0213421302134215" }, keys: { voice: "super", line: "X---------------", loud: 0.45 } }),
        A: part({ chords: ["Gm", "Eb", "Bb", "F"], ...fourFloor, bass: "..r...r...r..of.", arp: { voice: "pluck", line: "0.2.3.5.4.3.2.1." }, lead: { voice: "pluck", loud: 1.6, notes: [[0, 74, 3], [3, 77, 3], [6, 82, 4], [10, 81, 2], [12, 77, 4], [16, 79, 3], [19, 82, 3], [22, 87, 4], [26, 86, 2], [28, 82, 4], [32, 81, 3], [35, 77, 3], [38, 74, 6], [44, 77, 4], [48, 79, 3], [51, 81, 3], [54, 84, 8]] } }),
        S: part({ chords: ["Eb", "Eb", "F", "F"], kick: "x...x...x...x...", snare: "....x.......x...x.x.x.x.xxxxxxxx", hat: "................", keys: { voice: "super", line: "X-x-X-x-X-x-X-x-", loud: 0.7 }, arp: { voice: "pluck", line: "0123456701234567" }, rise: true }),
        D: part({ chords: ["Bb", "F", "Gm", "Eb"], ...fourFloor, crash: true, bass: "..rr..rr..rr..of", keys: { voice: "super", line: "X--X--X-X--X--X-" }, lead: { voice: "super", notes: [[0, 82, 3], [3, 81, 3], [6, 77, 4], [10, 74, 2], [12, 77, 4], [16, 81, 3], [19, 79, 3], [22, 77, 6], [28, 72, 4], [32, 82, 3], [35, 81, 3], [38, 79, 4], [42, 82, 2], [44, 86, 4], [48, 87, 6], [54, 86, 2], [56, 82, 8]] } }),
      },
    },
  },
  neonpiste: {
    id: "neonpiste", name: "Neonpiste", bpm: 172, swing: 0,
    form: ["I-d", "I", "S", "D", "D", "A", "A", "I-d", "S", "D", "D", "A", "D"],
    band: {
      kit: "club", bass: "reese", guitar: "strum",
      parts: {
        I: part({ chords: ["Am", "F", "C", "G"], kick: "x...............", snare: "........x.......", hat: "x.x.x.x.x.x.x.x.", arp: { voice: "pluck", line: "0.2.4.3.5.4.3.2." }, keys: { voice: "super", line: "X---------------", loud: 0.5 } }),
        S: part({ chords: ["F", "F", "G", "G"], kick: "x...x...x...x...", snare: "x...x...x...x...x.x.x.x.xxxxxxxx", hat: "................", keys: { voice: "super", line: "X---X---X---X---", loud: 0.7 }, rise: true }),
        D: part({ chords: ["Am", "F", "C", "G"], ...rollers, crash: true, bass: "r-----r-..r-f-r-", arp: { voice: "pluck", line: "0.2.4.3.5.4.3.2." }, lead: { voice: "super", notes: [[0, 76, 6], [6, 81, 6], [12, 84, 4], [16, 81, 6], [22, 77, 6], [28, 72, 4], [32, 79, 6], [38, 76, 6], [44, 72, 4], [48, 74, 6], [54, 79, 6], [60, 83, 4]] } }),
        A: part({ chords: ["Dm", "Am", "F", "G"], ...rollers, bass: "r---r---..o-r---", keys: { voice: "rhodes", line: "X-----x---x-----" }, lead: { voice: "pluck", loud: 1.6, notes: [[0, 81, 2], [2, 77, 2], [4, 74, 4], [10, 77, 2], [12, 81, 4], [16, 84, 2], [18, 81, 2], [20, 76, 4], [26, 72, 2], [28, 76, 4], [32, 77, 2], [34, 81, 2], [36, 84, 6], [44, 81, 4], [48, 79, 2], [50, 83, 2], [52, 86, 10]] } }),
      },
    },
  },
  nacht: {
    id: "nacht", name: "Nachtfahrt", bpm: 104, swing: 0,
    form: ["I-d", "I", "A", "B", "A", "B", "I", "A", "B", "B"],
    band: {
      kit: "club", bass: "synth", guitar: "strum", pump: true,
      parts: {
        I: part({ chords: ["Am", "F", "C", "G"], kick: "x...x...x...x...", snare: "................", hat: "x.x.x.x.x.x.x.x.", bass: "r.r.r.r.r.r.r.o.", arp: { voice: "pluck", line: "0213021342134213" } }),
        A: part({ chords: ["Am", "F", "C", "G"], kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.ox", crash: true, bass: "r.r.r.r.r.r.o.r.", arp: { voice: "pluck", line: "0.2.3.2.4.3.2.3.", loud: 0.5 }, keys: { voice: "super", line: "X---------------", loud: 0.55 }, lead: { voice: "super", loud: 0.9, notes: [[0, 76, 5], [6, 74, 2], [8, 72, 7], [16, 69, 5], [22, 72, 2], [24, 77, 7], [32, 76, 5], [38, 79, 2], [40, 76, 7], [48, 74, 7], [56, 71, 4], [60, 74, 4]] } }),
        B: part({ chords: ["F", "G", "Am", "Em"], kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.o.", crash: true, bass: "r.rrr.r.o.rrf.r.", keys: { voice: "super", line: "X-----X---X-----", loud: 0.8 }, lead: { voice: "solo", notes: [[0, 84, 6], [6, 81, 2], [8, 77, 8], [16, 83, 6], [22, 79, 2], [24, 74, 8], [32, 81, 3], [35, 84, 3], [38, 88, 6], [44, 84, 4], [48, 83, 8], [56, 79, 8]] } }),
      },
    },
  },
};
