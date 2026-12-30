/** The explorer's passport: one stamp for everything somebody does for the first time, so a newcomer finds it all. */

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

/** Where the stamps of the player in the open city are kept. */
export interface PassHost {
  /** Player and city; "" = nobody or no city. */
  key(): string;
  got(): readonly string[];
  add(id: string): void;
  stamped(stamp: Stamp, full: boolean): void;
}

/** One for each player in each city; the city itself keeps it (shared/src/passes.ts). */
export class Passport {
  private key = "";
  /** Given since the city was opened: the city may only know a moment later. */
  private readonly fresh = new Set<string>();
  private readonly secs = new Map<string, number>();

  constructor(private readonly host: PassHost) {}

  /** Another player or another city starts from what is kept there. */
  private look(): string {
    const key = this.host.key();
    if (key !== this.key) {
      this.key = key;
      this.fresh.clear();
      this.secs.clear();
    }
    return key;
  }

  has(id: string): boolean { return this.look() !== "" && (this.fresh.has(id) || this.host.got().includes(id)); }
  get count(): number { return STAMPS.reduce((sum, stamp) => sum + Number(this.has(stamp.id)), 0); }
  get next(): Stamp | null { return STAMPS.find((stamp) => !this.has(stamp.id)) ?? null; }

  /** `seconds`: how long it went on since the last call. */
  did(id: string, seconds = 0): void {
    const stamp = STAMPS.find((one) => one.id === id);
    if (!stamp || !this.look() || this.has(id)) return;
    const sum = (this.secs.get(id) ?? 0) + seconds;
    this.secs.set(id, sum);
    if (sum < stamp.hold) return;
    this.fresh.add(id);
    this.host.add(id);
    this.host.stamped(stamp, this.count === STAMPS.length);
  }
}
