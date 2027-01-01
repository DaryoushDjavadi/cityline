/** Which song goes with what somebody is doing. The songs themselves: songs.ts. */
import { SONGS, songSeconds } from "./songs.ts";

export type TunePlace = "surf" | "wake" | "water" | "sail" | "snow" | "skate" | "moto" | "bmx" | "car" | "train" | "air" | "sea" | "park";

/** The first one is the song of the place. */
export const PLAYLISTS: Readonly<Record<TunePlace, readonly string[]>> = {
  surf: ["welle", "riffkante", "hinterhof", "pulver"],
  wake: ["heckwelle", "pulver", "riffkante", "halfpipe"],
  water: ["riffkante", "heckwelle", "strand"],
  sail: ["rueckenwind", "nacht", "reggae"],
  snow: ["neonpiste", "halfpipe", "pulver", "hinterhof"],
  skate: ["randstein", "hinterhof", "halfpipe", "staubwolke"],
  moto: ["vollgas", "staubwolke", "randstein", "neonpiste"],
  bmx: ["hinterhof", "halfpipe", "staubwolke", "heckwelle"],
  car: ["nacht", "disco", "vollgas", "hinterhof", "strand", "neonpiste", "heckwelle", "reggae", "pulver"],
  train: ["bahnsteig", "kamin"],
  air: ["rueckenwind", "nacht"],
  sea: ["tiefblau"],
  park: ["zuckerwatte", "disco"],
};

const index = (id: string): number => SONGS.findIndex((song) => song.id === id);

/** Seconds without a place until it stops: changing the board is no reason for silence. */
const PATIENCE = 2.5;
/** A breath between two songs. */
const GAP = 3;

export class Soundtrack {
  song = -1;
  private place: TunePlace | null = null;
  private since = 0;
  private gone = 0;
  /** Where each list goes on. */
  private readonly next = new Map<TunePlace, number>();

  constructor(private readonly play: (song: number) => void, private readonly told: (name: string) => void) {}

  /** `now` in seconds; every now and then, not every picture. */
  step(place: TunePlace | null, now: number): void {
    if (!place) {
      if (this.song < 0) return void (this.place = null);
      if (!this.gone) this.gone = now;
      if (now - this.gone > PATIENCE) this.stop();
      return;
    }
    this.gone = 0;
    if (place !== this.place) {
      this.place = place;
      // A song that also fits here plays on
      if (this.song >= 0 && PLAYLISTS[place].includes(SONGS[this.song]!.id)) return;
      return this.start(now);
    }
    if (this.song >= 0 && now - this.since > songSeconds(this.song) + GAP) this.start(now);
  }

  skip(now: number): void {
    if (this.place) this.start(now);
  }

  stop(): void {
    if (this.song >= 0) this.play(-1);
    this.song = -1;
    this.place = null;
    this.gone = 0;
  }

  private start(now: number): void {
    const place = this.place!;
    const list = PLAYLISTS[place];
    let turn = this.next.get(place) ?? 0;
    let song = index(list[turn % list.length]!);
    if (song === this.song && list.length > 1) song = index(list[++turn % list.length]!);
    this.next.set(place, turn + 1);
    this.song = song;
    this.since = now;
    this.play(-1);
    this.play(song);
    this.told(SONGS[song]!.name);
  }
}
