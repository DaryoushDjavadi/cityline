/** The explorer's passport: one stamp for everything somebody does for the first time, so a newcomer finds it all. */
import type { KeyValueStore } from "../../../shared/src/index.ts";

export interface Stamp {
  id: string;
  title: string;
  /** What has to happen. */
  text: string;
  /** Picture in client/public/karten. */
  picture: string;
  /** Seconds of doing it until the stamp comes; 0 = as soon as it happens. */
  hold: number;
}

/** In the order somebody new should meet them. */
export const STAMPS: readonly Stamp[] = [
  { id: "walk", title: "Spaziergang", text: "Geh zu Fuß durch deine Stadt.", picture: "rad_walk", hold: 12 },
  { id: "goal", title: "Pfadfinder", text: "Setz auf der Karte ein Ziel und lauf hin.", picture: "rad_place", hold: 0 },
  { id: "car", title: "Führerschein", text: "Dreh eine Runde mit dem Auto.", picture: "rad_car", hold: 15 },
  { id: "skate", title: "Auf Rollen", text: "Fahr eine Runde Skateboard.", picture: "rad_skate", hold: 15 },
  { id: "bike", title: "Staub schlucken", text: "Setz dich auf das Pitbike oder das BMX.", picture: "rad_pitbike", hold: 15 },
  { id: "snow", title: "Pistenschwung", text: "Fahr mit Ski oder Snowboard den Berg hinunter.", picture: "rad_snow", hold: 15 },
  { id: "surf", title: "Wellenreiter", text: "Paddel zu einer Welle und steh auf.", picture: "rad_surf", hold: 3 },
  { id: "water", title: "Vollgas aufs Meer", text: "Fahr Jetski, Wakeboard, Kite oder Segelboot.", picture: "rad_jetski", hold: 15 },
  { id: "dive", title: "Abgetaucht", text: "Tauch ins Meer hinab.", picture: "rad_dive", hold: 10 },
  { id: "photo", title: "Postkarte", text: "Mach ein Foto von deiner Stadt.", picture: "rad_photo", hold: 0 },
  { id: "home", title: "Eigene vier Wände", text: "Bau dir ein Haus und geh hinein.", picture: "own_bungalow", hold: 0 },
  { id: "friend", title: "Zu zweit", text: "Spiel mit jemandem in derselben Stadt.", picture: "rad_friend", hold: 20 },
];
export const STAMP_COINS = 40;
export const FULL_COINS = 250;

const KEY = "cityline-pass:";

export class Passport {
  private owner = "";
  private readonly got = new Set<string>();
  private readonly secs = new Map<string, number>();

  constructor(private readonly store: () => KeyValueStore, private readonly stamped: (stamp: Stamp, full: boolean) => void) {}

  use(profile: string | null): void {
    if ((profile ?? "") === this.owner) return;
    this.owner = profile ?? "";
    this.got.clear();
    this.secs.clear();
    if (!this.owner) return;
    try {
      const raw = JSON.parse(this.store().getItem(KEY + this.owner) ?? "[]") as unknown;
      if (Array.isArray(raw)) for (const id of raw) if (STAMPS.some((stamp) => stamp.id === id)) this.got.add(id as string);
    } catch {
      // Unreadable: an empty passport
    }
  }

  has(id: string): boolean { return this.got.has(id); }
  get count(): number { return this.got.size; }
  get next(): Stamp | null { return STAMPS.find((stamp) => !this.got.has(stamp.id)) ?? null; }

  /** `seconds`: how long it went on since the last call. */
  did(id: string, seconds = 0): void {
    const stamp = STAMPS.find((one) => one.id === id);
    if (!stamp || !this.owner || this.got.has(id)) return;
    const sum = (this.secs.get(id) ?? 0) + seconds;
    this.secs.set(id, sum);
    if (sum < stamp.hold) return;
    this.got.add(id);
    try {
      this.store().setItem(KEY + this.owner, JSON.stringify([...this.got]));
    } catch {
      // Private mode: it holds until the page is closed
    }
    this.stamped(stamp, this.got.size === STAMPS.length);
  }
}
