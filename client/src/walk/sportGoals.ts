/**
 * Small goals for every board and bike: always three open ones, each a bit harder than the last, kept on this device.
 * The sports only report what happened (`hit`, `points`), everything else is decided here.
 */
import { playSfx } from "../audio/sfx.ts";
import { MARK_KINDS } from "../../../shared/src/marks.ts";
import { EARN_CAP, SHOP_BOARDS } from "../../../shared/src/wallet.ts";
import { wallet } from "../game/wallet.ts";
import { LEVELS, sportLevel } from "./sportLevel.ts";
import { howHtml, TRICKS, tricksCalled, type TrickEntry } from "./trickList.ts";
import { OWN_BOARD } from "../../../shared/src/art.ts";
import { artUrl, myArt } from "../render/artTextures.ts";
import { BOARD_STYLES, RANK_STYLES, styleCanvas } from "./boardStyles.ts";

export type Sport = "snow" | "wake" | "surf" | "skate" | "bike" | "water" | "bmx" | "drive" | "hunt";

export interface Goal {
  id: string;
  text: string;
  /** What has to happen … */
  on: string;
  /** … how often in total, or how much at once (`once`). */
  need: number;
  once?: boolean;
}

const sum = (id: string, text: string, on: string, need = 1): Goal => ({ id, text, on, need });
const once = (id: string, text: string, on: string, need: number): Goal => ({ id, text, on, need, once: true });

export const GOALS: Record<Sport, readonly Goal[]> = {
  snow: [
    sum("land", "Einen Sprung sauber landen", "land"),
    sum("flow", "3 Schwünge am Stück: Flow", "flow"),
    once("p1", "1.000 Punkte in einer Abfahrt", "points", 1000),
    sum("spin", "Eine 360 landen", "spin360"),
    sum("flip", "Einen Backflip landen", "backflip"),
    sum("grind", "Über 3 Rails oder Boxen sliden", "grind", 3),
    once("air", "2 Sekunden in der Luft bleiben", "air", 2),
    sum("gates", "20 Tore treffen", "gate", 20),
    sum("front", "Einen Frontflip landen", "frontflip"),
    once("p2", "5.000 Punkte in einer Abfahrt", "points", 5000),
    sum("groomer", "Über die Pistenraupe springen", "groomer"),
    sum("tow", "300 m vom Schneemobil ziehen lassen", "tow", 3),
    once("spin7", "Eine 720 landen", "spin", 4),
    once("double", "Einen doppelten Flip landen", "flips", 2),
    once("p3", "15.000 Punkte in einer Abfahrt", "points", 15000),
  ],
  wake: [
    sum("land", "Einen Sprung über die Welle landen", "land"),
    sum("spin", "Eine 180 oder mehr landen", "spin180"),
    once("p1", "1.500 Punkte in einer Fahrt", "points", 1500),
    sum("flip", "Einen Backflip landen", "backflip"),
    sum("slide", "Über einen Slider rutschen", "slide"),
    once("chain3", "Kette mit 3 Tricks", "chain", 3),
    once("air", "2 Sekunden in der Luft bleiben", "air", 2),
    once("spin3", "Eine 360 landen", "spin", 2),
    once("p2", "6.000 Punkte in einer Fahrt", "points", 6000),
    once("chain6", "Kette mit 6 Tricks", "chain", 6),
    sum("flip10", "10 Backflips landen", "backflip", 10),
    once("p3", "20.000 Punkte in einer Fahrt", "points", 20000),
  ],
  surf: [
    sum("catch", "Eine Welle erwischen", "catch"),
    sum("turn", "3 Turns fahren", "turn", 3),
    sum("perfect", "Ein perfekter Take-off", "perfect"),
    sum("snap", "Einen Lip-Snap fahren", "snap"),
    once("p1", "1.500 Punkte sammeln", "points", 1500),
    sum("cutback", "Einen Cutback fahren", "cutback"),
    sum("tube", "Durch die Tube fahren", "tube"),
    sum("air", "Ein Air landen", "air"),
    once("chain4", "4 Manöver am Stück", "chain", 4),
    sum("duck", "3 Wellen durchtauchen", "duck", 3),
    once("p2", "6.000 Punkte sammeln", "points", 6000),
    sum("tube5", "5 Mal durch die Tube", "tube", 5),
    sum("lip", "Auf der Lippe grinden", "lip"),
    sum("spin", "Einen Spin landen", "spin"),
    once("chain7", "7 Manöver am Stück", "chain", 7),
    once("p3", "20.000 Punkte sammeln", "points", 20000),
  ],
  skate: [
    sum("ollie", "Einen Ollie springen", "ollie"),
    sum("flip", "Einen Fliptrick stehen", "fliptrick"),
    sum("grind", "Eine Kante grinden", "grind"),
    once("c1", "Kombo mit 1.000 Punkten", "combo", 1000),
    sum("manual", "Einen Manual fahren", "manual"),
    once("len4", "4 Tricks in einer Kombo", "length", 4),
    sum("grind10", "10 Grinds", "grind", 10),
    once("p1", "10.000 Punkte sammeln", "points", 10000),
    once("c2", "Kombo mit 5.000 Punkten", "combo", 5000),
    sum("flip25", "25 Fliptricks", "fliptrick", 25),
    once("len8", "8 Tricks in einer Kombo", "length", 8),
    once("c3", "Kombo mit 20.000 Punkten", "combo", 20000),
  ],
  bike: [
    sum("land", "Einen Sprung landen", "land"),
    once("wheelie", "2 Sekunden Wheelie", "wheelie", 2),
    sum("lap", "Eine Runde auf der Strecke fahren", "lap"),
    sum("whip", "Einen Whip landen", "whip"),
    once("p1", "1.500 Style in einer Fahrt", "points", 1500),
    sum("flip", "Einen Backflip landen", "backflip"),
    sum("best", "Die eigene Bestzeit schlagen", "best"),
    once("chain3", "Kette mit 3 Tricks", "chain", 3),
    once("whip90", "Whip mit 90 Grad", "whipdeg", 90),
    once("wheelie5", "5 Sekunden Wheelie", "wheelie", 5),
    once("p2", "8.000 Style in einer Fahrt", "points", 8000),
    once("double", "Einen doppelten Backflip landen", "flips", 2),
  ],
  water: [
    sum("jump", "Einen Sprung landen", "jump"),
    sum("spin", "Im Sprung drehen und landen", "spin"),
    once("c1", "Kombo mit 500 Punkten", "combo", 500),
    sum("wave", "Eine Welle reiten", "wave"),
    sum("tack", "Mit dem Segel dreimal wenden", "tack", 3),
    sum("flip", "Einen Salto landen", "flip"),
    sum("grab", "Einen Grab landen", "grab"),
    once("high", "5 Meter hoch springen", "height", 5),
    once("c2", "Kombo mit 3.000 Punkten", "combo", 3000),
    sum("rush", "Mit vollem Wind fahren", "rush"),
    sum("flip10", "10 Saltos landen", "flip", 10),
    once("p1", "15.000 Punkte sammeln", "points", 15000),
  ],
  bmx: [
    sum("hop", "Einen Bunny Hop springen", "hop"),
    sum("manual", "Einen Manual fahren", "manual"),
    once("c1", "Kombo mit 500 Punkten", "combo", 500),
    sum("spin", "Im Sprung drehen und landen", "spin"),
    sum("jump", "3 Sprünge über Rampen", "jump", 3),
    sum("flip", "Einen Salto landen", "flip"),
    sum("whip", "Einen Tailwhip landen", "whip"),
    sum("bar", "Einen Barspin landen", "bar"),
    sum("grind", "Mit dem BMX über 3 Kanten oder Rails grinden", "grind", 3),
    once("len4", "4 Tricks in einer Kombo", "length", 4),
    sum("grab", "Freihändig fliegen und landen", "grab"),
    once("c2", "Kombo mit 4.000 Punkten", "combo", 4000),
    sum("pick", "5-mal Toothpick oder Icepick", "pick", 5),
    sum("whip10", "10 Tailwhips", "whip", 10),
    once("p1", "15.000 Punkte sammeln", "points", 15000),
  ],
  hunt: [
    sum("first", "Erstes Wild im Wald erlegen", "catch"),
    sum("sneak", "Im Schleichen ein Tier treffen", "sneak_catch"),
    sum("scope", "Einen Treffer mit Zielfernrohr landen", "scope_catch"),
    sum("far", "Ein Tier aus über 45 m treffen", "long_shot"),
    sum("three", "3 Tiere im Wald erlegen", "catch", 3),
    once("p1", "1.000 Jagd-Punkte sammeln", "points", 1000),
    sum("night", "Nachts ein Wildschwein oder einen Wolf treffen", "night_catch"),
    sum("ten", "10 Tiere erlegen", "catch", 10),
    once("species9", "Alle 9 Wildarten einmal erlegen", "species_kinds", 9),
  ],
  drive: [
    sum("drift", "Mit dem Auto driften", "drift"),
    once("d1", "Ein Drift mit 300 Punkten", "driftpoints", 300),
    sum("jump", "Mit dem Schneemobil springen", "jump"),
    sum("drift10", "10 Drifts", "drift", 10),
    sum("donut", "Einen Donut drehen", "donut"),
    once("c1", "Kombo mit 1.500 Punkten", "combo", 1500),
    sum("flip", "Mit dem Schneemobil einen Salto landen", "flip"),
    once("d2", "Ein Drift mit 1.000 Punkten", "driftpoints", 1000),
    once("high", "5 Meter hoch springen", "height", 5),
    once("c2", "Kombo mit 6.000 Punkten", "combo", 6000),
    sum("donut10", "10 Donuts", "donut", 10),
    once("p1", "15.000 Punkte sammeln", "points", 15000),
  ],
};

const RANKS = ["Neuling", "Könner", "Profi", "Legende"] as const;
const STEPS = [0, 0.25, 0.6, 1] as const;
/** Goals needed for a rank. */
export const goalsFor = (rank: number, all: number): number => Math.ceil(all * STEPS[rank]! - 1e-9);
export const rankIndex = (done: number, all: number): number => (done >= goalsFor(3, all) ? 3 : done >= goalsFor(2, all) ? 2 : done >= goalsFor(1, all) ? 1 : 0);
export const rankOf = (done: number, all: number): string => RANKS[rankIndex(done, all)]!;

/** Which goals are done and how far the others are. Pure, no page needed. */
export class GoalBook {
  done = new Set<string>();
  /** Tricks landed at least once, and the one to practise next. */
  tricks = new Set<string>();
  aim = "";
  count: Record<string, number> = {};

  constructor(readonly sport: Sport, saved?: string | null) {
    try {
      const old = JSON.parse(saved ?? "null") as { done?: string[]; count?: Record<string, number>; tricks?: string[]; aim?: string } | null;
      const known = new Set(GOALS[sport].map((g) => g.id));
      this.done = new Set((old?.done ?? []).filter((id) => known.has(id)));
      this.count = old?.count ?? {};
      const all = new Set(TRICKS[sport].map((trick) => trick.id));
      this.tricks = new Set((old?.tricks ?? []).filter((id) => all.has(id)));
      this.aim = old?.aim && all.has(old.aim) && !this.tricks.has(old.aim) ? old.aim : "";
    } catch {
      // unreadable: start again
    }
  }

  get open(): Goal[] {
    return GOALS[this.sport].filter((g) => !this.done.has(g.id)).slice(0, 3);
  }

  /** Something happened. Returns the goals this has just finished. Goals further down count as well. */
  hit(what: string, amount: number): { won: Goal[]; moved: Goal | null } {
    const won: Goal[] = [];
    let moved: Goal | null = null;
    const shown = this.open;
    for (const goal of GOALS[this.sport]) {
      if (this.done.has(goal.id)) continue;
      if (goal.on !== what) continue;
      if (goal.once) {
        if (amount >= goal.need) won.push(goal);
        continue;
      }
      this.count[goal.id] = (this.count[goal.id] ?? 0) + amount;
      if (this.count[goal.id]! >= goal.need) won.push(goal);
      else if (shown.includes(goal)) moved = goal;
    }
    for (const goal of won) {
      this.done.add(goal.id);
      delete this.count[goal.id];
    }
    return { won, moved };
  }

  /** Landed: returns the tricks that are new. */
  land(names: Iterable<string>): TrickEntry[] {
    const fresh: TrickEntry[] = [];
    for (const name of names) {
      for (const trick of tricksCalled(this.sport, name)) {
        if (this.tricks.has(trick.id)) continue;
        this.tricks.add(trick.id);
        if (this.aim === trick.id) this.aim = "";
        fresh.push(trick);
      }
    }
    return fresh;
  }

  save(): string {
    return JSON.stringify({ done: [...this.done], count: this.count, tricks: [...this.tricks], aim: this.aim });
  }
}

const KEY = "cityline-sport-ziele:";
const LOOK = "cityline-sport-design:";
/** Colour of the first look on its button. */
const FIRST = { snow: "#f4e7c9", wake: "#1f7f8c", surf: "#f6f0de", skate: "#2f9c9c" };

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage full or blocked: it still counts for this ride
  }
};

/** Points that count as a good ride: brings about 40 Taler, a small one still a few. */
const GOOD_RIDE: Record<Sport, number> = { snow: 6000, wake: 6000, surf: 6000, skate: 10000, bike: 8000, water: 10000, bmx: 8000, drive: 8000, hunt: 2400 };
export const ridePay = (sport: Sport, points: number): number => (points < 100 ? 0 : Math.min(EARN_CAP.ride, Math.round(40 * Math.sqrt(points / GOOD_RIDE[sport]))));

const SPORTS = Object.keys(GOALS) as Sport[];
/** A design from the shop, for every sport at once. */
export const wearEverywhere = (design: number): void => {
  for (const sport of SPORTS) write(LOOK + sport, String(design));
  sportGoals.refresh(design);
};
export const wornEverywhere = (design: number): boolean => SPORTS.every((sport) => Number(read(LOOK + sport)) === design);
const ownsDesign = (design: number): boolean => design === OWN_BOARD ? myArt.board !== "" : wallet.owns(SHOP_BOARDS[design - RANK_STYLES]?.id ?? "");

/** Every design this player may ride: from the shop and from the ranks. */
export function ownedDesigns(): number[] {
  const rank = Math.max(...SPORTS.map((sport) => rankIndex(new GoalBook(sport, read(KEY + sport)).done.size, GOALS[sport].length)));
  return BOARD_STYLES.map((_, index) => index).filter((index) => (index < RANK_STYLES ? index <= rank : ownsDesign(index)));
}

const MARK_IDS = new Set(MARK_KINDS.map((kind) => kind.id));

/** What one rides on, to change in the star card. */
export interface GearChoice {
  label: string;
  names: readonly string[];
  notes: readonly string[];
  /** What stands behind the name, such as a price. */
  tags?: (index: number) => string;
  worn: () => number;
  pick: (index: number) => void;
}

class SportGoals {
  /** Set by the game: opens the shop. */
  onShop: (() => void) | null = null;
  /** Opens the studio for own paintings. */
  onPaint: (() => void) | null = null;
  /** Clean landing with the names of the trick list, or null for a fall. */
  onTrick: ((names: readonly string[] | null) => void) | null = null;
  /** Best values of a ride when it is over, by id of MARK_KINDS. */
  onRide: ((values: Readonly<Record<string, number>>) => void) | null = null;
  private bests: Record<string, number> = {};
  private book: GoalBook | null = null;
  private box: HTMLElement | null = null;
  private timer = 0;
  private queue: string[] = [];
  private lastPoints = 0;
  private wear: ((design: number) => void) | null = null;
  private design = 0;
  private gear: GearChoice | null = null;
  private readonly open = new Set<string>();
  private card: HTMLElement | null = null;
  /** Opened by hand: goals and designs are shown. */
  private picking = false;

  /** Design on the board right now, so friends see the same one. */
  get worn(): number {
    return this.book ? this.design : 0;
  }

  /** `wear` puts a design (index in BOARD_STYLES) on the board of this ride. */
  begin(sport: Sport, wear: (design: number) => void, gear: GearChoice | null = null): void {
    this.end();
    this.gear = gear;
    sportLevel.load();
    this.book = new GoalBook(sport, read(KEY + sport));
    this.wear = wear;
    const wish = Number(read(LOOK + sport)) || 0;
    this.design = wish >= RANK_STYLES ? (ownsDesign(wish) ? wish : 0) : Math.min(wish, rankIndex(this.book.done.size, GOALS[sport].length));
    if (this.design > 0) wear(this.design);
    this.lastPoints = 0;
    const box = document.createElement("div");
    box.setAttribute("role", "button");
    box.id = "sport-goals";
    box.setAttribute("aria-label", "Ziele zeigen");
    // The boards steer with touches anywhere on the screen: this one is ours
    box.addEventListener("pointerdown", (event) => event.stopPropagation());
    box.addEventListener("click", () => {
      window.clearTimeout(this.timer);
      this.picking = box.dataset.view !== "list";
      this.show(this.picking ? "list" : "chip");
      if (this.picking) this.later(9000);
    });
    this.box = box;
    document.body.append(box);
    // Only the small star: the card opens when it is tapped, never on its own
    this.show("chip");
  }

  hit(what: string, amount = 1): void {
    if (!this.book || !this.box) return;
    const mark = `${this.book.sport}-${what}`;
    if (MARK_IDS.has(mark) && amount > (this.bests[mark] ?? 0)) this.bests[mark] = amount;
    const before = this.book.done.size;
    const { won, moved } = this.book.hit(what, amount);
    if (won.length === 0 && !moved && what === "points") return;
    write(KEY + this.book.sport, this.book.save());
    const all = GOALS[this.book.sport].length;
    for (const goal of won) {
      this.queue.push(goal.text);
      wallet.earn("goal", EARN_CAP.goal);
    }
    if (won.length === 0 && !moved) return;
    if (won.length > 0) {
      const rank = rankIndex(this.book.done.size, all);
      if (rank !== rankIndex(before, all)) {
        wallet.earn("rank", EARN_CAP.rank);
        this.queue.push(`Rang ${RANKS[rank]}: Design „${BOARD_STYLES[rank]!.name}“ freigeschaltet`);
        this.choose(rank);
      }
      if (this.box.dataset.view !== "won") this.nextWin();
    }
  }

  /** Done in the air or on a rail: counts for the trick list as soon as the landing holds. */
  tried(...names: string[]): void {
    for (const name of names) if (name) this.open.add(name);
  }

  failed(): void {
    this.open.clear();
    this.onTrick?.(null);
  }

  landed(): void {
    if (this.open.size === 0) return;
    if (this.book && this.onTrick) {
      const { sport } = this.book;
      const names = [...this.open].flatMap((name) => tricksCalled(sport, name).map((trick) => trick.name));
      if (names.length > 0) this.onTrick([...new Set(names)]);
    }
    const fresh = this.book?.land(this.open) ?? [];
    this.open.clear();
    if (!this.book || !this.box || fresh.length === 0) return;
    write(KEY + this.book.sport, this.book.save());
    for (const trick of fresh) {
      wallet.earn("trick", EARN_CAP.trick);
      this.queue.push(`Neuer Trick: ${trick.name}`);
    }
    if (this.card) this.fillTricks();
    if (this.box.dataset.view !== "won") this.nextWin();
  }

  /** Counts right away. */
  did(...names: string[]): void {
    this.tried(...names);
    this.landed();
  }

  /** Points of this ride so far; call it whenever they change. */
  points(total: number): void {
    if (total <= this.lastPoints) return;
    this.lastPoints = total;
    this.hit("points", total);
  }

  /** Points of this ride. */
  get total(): number { return this.lastPoints; }

  refresh(design: number): void {
    if (this.book) this.choose(design);
  }

  end(): void {
    if (this.book && Object.keys(this.bests).length > 0) this.onRide?.(this.bests);
    this.bests = {};
    if (this.book) wallet.earn("ride", Math.min(EARN_CAP.ride, Math.round(ridePay(this.book.sport, this.lastPoints) * sportLevel.pay)));
    this.lastPoints = 0;
    this.open.clear();
    this.closeTricks();
    window.clearTimeout(this.timer);
    this.queue.length = 0;
    this.box?.remove();
    this.box = null;
    this.book = null;
    this.wear = null;
  }

  private choose(design: number): void {
    if (!this.book) return;
    this.design = design;
    write(LOOK + this.book.sport, String(design));
    this.wear?.(design);
  }

  /** One button per rank: the painted board, or a lock with the goals still missing. */
  private designs(book: GoalBook, all: number): HTMLElement {
    const row = document.createElement("span");
    row.className = "sg-designs";
    const open = rankIndex(book.done.size, all);
    BOARD_STYLES.forEach((style, index) => {
      if (index >= RANK_STYLES && !ownsDesign(index)) return;
      const button = document.createElement("button");
      button.type = "button";
      const left = goalsFor(index, all) - book.done.size;
      const locked = index > open && index < RANK_STYLES;
      button.className = locked ? "sg-design locked" : "sg-design";
      button.setAttribute("aria-pressed", String(index === this.design));
      button.setAttribute("aria-label", locked ? `Design ${style.name}, noch ${left} Ziele` : `Design ${style.name}`);
      button.title = style.name;
      const canvas = !(book.sport in FIRST) ? null : styleCanvas(index);
      if (canvas) button.style.backgroundImage = `url(${canvas.toDataURL("image/webp")})`;
      else button.style.backgroundColor = index === 0 && book.sport in FIRST ? FIRST[book.sport as keyof typeof FIRST] : `#${style.bike.toString(16).padStart(6, "0")}`;
      if (locked) {
        const count = document.createElement("b");
        count.textContent = `noch ${left}`;
        button.append(count);
      }
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        button.blur();
        if (locked) return;
        playSfx("click");
        this.choose(index);
        this.show("list");
        this.later(4000);
      });
      row.append(button);
    });
    if (myArt.board) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sg-design";
      button.setAttribute("aria-pressed", String(this.design === OWN_BOARD));
      button.setAttribute("aria-label", "Design Selbst gemalt");
      button.title = "Selbst gemalt";
      button.style.backgroundImage = `url(${artUrl(myArt.board)})`;
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        button.blur();
        playSfx("click");
        this.choose(OWN_BOARD);
        this.show("list");
        this.later(4000);
      });
      row.append(button);
    }
    return row;
  }

  /** How easily one falls: beginner, normal, pro. */
  private levelRow(): HTMLElement {
    return this.choice({ label: "Schwierigkeit", names: LEVELS.map((level) => level.name), notes: ["Stürze sind selten", "Wie bisher", "Sauber landen, dafür mehr Taler"], worn: () => sportLevel.index, pick: (index) => sportLevel.save(index) });
  }

  private choice(from: GearChoice): HTMLElement {
    const row = document.createElement("span");
    row.className = from.names.length > 3 ? "sg-level sg-many" : "sg-level";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", from.label);
    from.names.forEach((name, index) => {
      const button = document.createElement("button");
      button.type = "button";
      const tag = from.tags?.(index) ?? "";
      button.textContent = name;
      if (tag) button.append(Object.assign(document.createElement("small"), { textContent: tag }));
      button.title = from.notes[index] ?? "";
      button.setAttribute("aria-pressed", String(index === from.worn()));
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        button.blur();
        from.pick(index);
        playSfx("click");
        this.show("list");
        this.later(4000);
      });
      row.append(button);
    });
    return row;
  }

  private tricksButton(book: GoalBook): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sg-shop";
    button.textContent = `Alle Tricks ${book.tricks.size}/${TRICKS[book.sport].length}`;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      button.blur();
      this.openTricks();
    });
    return button;
  }

  /** The list of all tricks: a card at the side, the ride goes on next to it. */
  private openTricks(): void {
    this.closeTricks();
    this.show("chip");
    const card = document.createElement("section");
    card.id = "trick-list";
    card.setAttribute("aria-label", "Tricks");
    // The boards steer with touches anywhere on the screen, and zoom with the wheel
    for (const type of ["pointerdown", "wheel", "touchstart", "touchmove"]) card.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    card.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (!button || !this.book) return;
      button.blur();
      if (button.className === "tk-close") return this.closeTricks();
      const id = button.dataset.trick!;
      this.book.aim = this.book.aim === id ? "" : id;
      write(KEY + this.book.sport, this.book.save());
      // On a phone the card lies over the sticks
      if (this.book.aim && matchMedia("(pointer: coarse)").matches) this.closeTricks();
      else this.fillTricks();
      this.show("chip");
    });
    this.card = card;
    this.fillTricks();
    document.body.append(card);
  }

  private closeTricks(): void {
    this.card?.remove();
    this.card = null;
  }

  private fillTricks(): void {
    const { card, book } = this;
    if (!card || !book) return;
    const at = card.querySelector(".tk-rows")?.scrollTop ?? 0;
    const all = TRICKS[book.sport];
    card.innerHTML = `<header><b>Tricks ${book.tricks.size}/${all.length}</b><button type="button" class="tk-close" aria-label="Schließen">×</button></header>
      <div class="tk-rows">${all.map((trick) => {
        const done = book.tricks.has(trick.id);
        const aim = book.aim === trick.id;
        return `<button type="button" data-trick="${trick.id}" class="${done ? "done" : aim ? "aim" : ""}" ${done ? "disabled" : `aria-pressed="${aim}"`}><i aria-hidden="true">${done ? "✓" : ""}</i><b>${trick.name}</b><span class="tk-how">${howHtml(trick)}</span>${trick.keys ? `<kbd>${trick.keys}</kbd>` : ""}</button>`;
      }).join("")}</div>`;
    card.querySelector(".tk-rows")!.scrollTop = at;
  }

  private paintButton(): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sg-shop";
    button.textContent = "Selbst malen";
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      button.blur();
      this.onPaint?.();
    });
    return button;
  }

  private shopButton(): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sg-shop";
    button.innerHTML = `Laden<span class="coins">${wallet.coins.toLocaleString("de-DE")}</span>`;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      button.blur();
      this.onShop?.();
    });
    return button;
  }

  private later(ms: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.queue.length > 0 ? this.nextWin() : this.show("chip")), ms);
  }

  private nextWin(): void {
    this.picking = false;
    const text = this.queue.shift();
    if (!text) return this.show("chip");
    this.show("won", text);
    playSfx("achievement");
    this.later(2000);
  }

  private show(view: "list" | "chip" | "won", text = ""): void {
    const { box, book } = this;
    if (!box || !book) return;
    const all = GOALS[book.sport].length;
    box.dataset.view = view;
    const line = (className: string, content: string): HTMLElement => {
      const node = document.createElement("span");
      node.className = className;
      node.textContent = content;
      return node;
    };
    const star = line("sg-star", book.done.size >= all ? "★" : `★ ${book.done.size}/${all}`);
    if (view === "won") {
      box.replaceChildren(line("sg-star", "★"), line("sg-won", text));
      return;
    }
    if (view === "chip") {
      this.picking = false;
      box.replaceChildren(star);
      const aim = TRICKS[book.sport].find((trick) => trick.id === book.aim);
      if (aim) {
        const row = line("sg-aim", "");
        row.innerHTML = `<b>${aim.name}</b><span class="tk-how">${howHtml(aim)}</span>${aim.keys ? `<kbd>${aim.keys}</kbd>` : ""}`;
        box.append(row);
      }
      return;
    }
    const list = book.open.map((goal) => {
      const row = line("sg-row", goal.text);
      if (!goal.once && goal.need > 1) row.append(line("sg-count", `${Math.min(goal.need, book.count[goal.id] ?? 0)}/${goal.need}`));
      return row;
    });
    box.replaceChildren(line("sg-star", `★ ${book.done.size}/${all} · ${rankOf(book.done.size, all)}`), ...(list.length > 0 ? list : [line("sg-all", "Alle Ziele geschafft!")]), ...(this.picking ? [...(this.gear ? [this.choice(this.gear)] : []), this.levelRow(), this.tricksButton(book), this.designs(book, all), this.paintButton(), this.shopButton()] : []));
  }
}

export const sportGoals = new SportGoals();
