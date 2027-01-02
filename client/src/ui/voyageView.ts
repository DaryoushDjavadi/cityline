/** Sea map and trips to the islands nearby: choose one, steer across, get off and look around. The city is not touched. */
import type * as THREE from "three";
import { PadStick } from "../walk/padStick.ts";
import { IslandShape, ISLAND_INFO, neighbours, PirateCrew, PIRATES, readLog, VoyageBoat, writeLog, type Neighbour, type VoyageLog } from "../walk/voyage.ts";
import { VoyageScene } from "../render/voyageScene.ts";
import type { AvatarConfig } from "./avatarConfig.ts";
import { MarketBoard, type MarketHost } from "./marketBoard.ts";
import { ISLE_SIZES, ISLE_STAGES } from "../../../shared/src/index.ts";
import { KEEP_MAX, type Isle, type IsleBook } from "./isleBook.ts";
import { WalkMode } from "./walkMode.ts";

export interface OtherIsland { code: string; name: string; note: string; image?: string }
export interface VoyageHost {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  low(): boolean;
  avatar(): AvatarConfig;
  sound(cue: "click" | "throw" | "hit" | "win" | "cash" | "splash"): void;
  /** Taler that really came in. */
  pay(amount: number): number;
  /** Hide the change of scenery, then call back. */
  wipe(then: () => void): void;
  started(): void;
  /** Cities of other players to sail to. */
  others(): Promise<OtherIsland[]>;
  visit(code: string): void;
  online(): boolean;
  /** The islands around the own city. */
  book(): IsleBook;
  left(): void;
  market: MarketHost;
}

const REWARD = { chest: 50, shells: 30, gift: 15 } as const;
const TALK = [
  "Bei Ostwind riecht man die Frittenbude deiner Stadt bis hier.",
  "Auf der Pirateninsel liegt eine Kiste. Die Bande läuft weg, wenn man sie ordentlich mit Farbe trifft.",
  "Fisch, Holz, Erz: Irgendwer braucht immer etwas.",
  "Auf der wilden Insel gibt es Hirsche. Schleich dich leise an, sonst sind sie weg.",
  "Schönes Boot! Mein Großvater hatte auch so eins, nur ohne Motor.",
];
const coarse = (): boolean => window.matchMedia("(pointer: coarse)").matches;
const day = (): string => new Date().toLocaleDateString("sv");

const make = (tag: string, cls: string, text = ""): HTMLElement => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (cls: string, text: string, act: () => void): HTMLButtonElement => {
  const el = make("button", cls, text) as HTMLButtonElement;
  el.type = "button";
  el.addEventListener("click", act);
  return el;
};

export class VoyageView {
  active = false;
  scene: VoyageScene | null = null;
  boat: VoyageBoat | null = null;
  crew: PirateCrew | null = null;
  island: Neighbour | null = null;
  readonly walk: WalkMode;
  readonly stall: MarketBoard;
  private seed = 0;
  private town = "";
  private book: IsleBook | null = null;
  private picked = 0;
  private mapNote: HTMLElement | null = null;
  private log: VoyageLog = { seen: [], paid: {} };
  private shape: IslandShape | null = null;
  private found = 0;
  private talked = 0;
  private opened = false;
  private nextThrow = 0;
  private offerKey = "";
  private switching = false;
  private readonly keys = new Set<string>();
  private readonly map = make("div", "vy-map");
  private readonly hud = make("div", "vy-hud");
  private readonly title = make("b", "");
  private readonly state = make("span", "");
  private readonly note = make("p", "vy-note");
  private readonly go: HTMLButtonElement;
  private readonly toss: HTMLButtonElement;
  private readonly pad = make("div", "sk-stick vy-pad");
  private readonly stick: PadStick;
  private readonly paint = make("i", "vy-paint");
  private noteLeft = 0;
  private busy = false;

  constructor(private readonly host: VoyageHost) {
    this.stall = new MarketBoard(host.market);
    this.walk = new WalkMode({
      eye: 1.7, speed: 4.6, canvas: () => host.canvas,
      blocked: (x, z) => this.scene?.blocked(x, z) ?? false,
      groundY: (x, z) => this.scene?.groundY(x, z) ?? 0,
      pose: (x, y, z, yaw, pitch) => this.scene?.pose(x, y, z, yaw, pitch),
      rescue: () => this.shape?.ashore(this.boat?.x ?? 0, this.boat?.z ?? 1) ?? null,
      parkour: {
        ground: (x, z) => this.scene?.groundY(x, z) ?? 0,
        top: (x, z) => this.scene?.roofAt(x, z) ?? -Infinity,
        blocked: (x, z) => this.scene?.solidAt(x, z) ?? false,
        water: (x, z) => this.scene?.wet(x, z) ?? false,
      },
      camera: () => this.scene!.camera,
      body: () => (this.scene ? { parent: this.scene.people, avatar: host.avatar() } : null),
      pick: () => {
        if (this.island?.kind === "pirates" && !coarse()) this.throwBall();
        return false;
      },
      ended: () => { if (!this.switching) this.exit(); },
      onOffer: () => this.act(),
    }, "voyage");
    this.map.id = "sea-map";
    this.map.hidden = true;
    this.map.addEventListener("click", (event) => { if (event.target === this.map) this.closeMap(); });
    this.hud.id = "voyage-hud";
    this.hud.hidden = true;
    const plate = make("div", "vy-plate");
    plate.append(this.title, this.state);
    this.go = button("vy-go", "", () => this.land());
    this.toss = button("vy-toss", "Werfen", () => undefined);
    this.toss.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.throwBall();
    });
    this.pad.setAttribute("aria-label", "Boot steuern");
    this.pad.append(make("i", ""), make("span", "t", "Gas"), make("span", "b", "Zurück"));
    this.stick = new PadStick(this.pad, () => undefined);
    this.note.setAttribute("role", "status");
    this.hud.append(this.paint, plate, button("vy-exit", "Nach Hause", () => this.exit()), this.note, this.go, this.pad, this.toss);
    document.body.append(this.map, this.hud);
    window.addEventListener("keydown", this.key, true);
    window.addEventListener("keyup", this.keyUp, true);
    window.addEventListener("blur", () => this.keys.clear());
  }

  get mapOpen(): boolean { return !this.map.hidden; }

  private readonly key = (event: KeyboardEvent): void => {
    if (this.mapOpen && event.key === "Escape") {
      event.stopImmediatePropagation();
      this.closeMap();
      return;
    }
    if (!this.active || this.walk.active || (event.target as HTMLElement).closest?.("input, textarea")) return;
    event.stopImmediatePropagation();
    if (event.code === "Escape") this.exit();
    else if (event.code === "KeyE" && !this.go.hidden) this.land();
    else this.keys.add(event.code);
    if (/^(Arrow|Space)/.test(event.code)) event.preventDefault();
  };

  private readonly keyUp = (event: KeyboardEvent): void => { this.keys.delete(event.code); };

  /** The map: the own island in the middle, the others around it. */
  openMap(seed: number, town: string): void {
    this.seed = seed;
    this.log = readLog(seed, localStorage);
    this.book = this.host.book();
    this.town = town;
    this.picked = this.book.near.find((isle) => !isle.seen)?.seed ?? this.book.near[0]!.seed;
    this.map.hidden = false;
    this.paintMap();
  }

  private paintMap(): void {
    const { seed, book } = this;
    if (!book) return;
    const around = book.near;
    const turn = (seed % 60) / 60;
    const at = (isle: Isle, i: number): [number, number] => {
      const angle = ((i + turn) / around.length) * Math.PI * 2;
      const far = 0.86 + (isle.seed % 15) / 100;
      return [200 + Math.sin(angle) * far * 145, 150 - Math.cos(angle) * far * 106];
    };
    const blot = (x: number, y: number, s: number, r: number): string => {
      const shape = new IslandShape("wild", s);
      return Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        const d = (shape.shore(a) / 74) * r;
        return `${(x + Math.cos(a) * d).toFixed(1)},${(y + Math.sin(a) * d * 0.8).toFixed(1)}`;
      }).join(" ");
    };
    const house = "M-9 8V-1L0-9L9-1V8Z";
    const small = "M-13 8V0L-7-6L-1 0V8ZM1 8V-1L7-8L13-1V8Z";
    const tall = "M-15 9V-4H-7V9ZM-5 9V-13H4V9ZM6 9V-7H14V9Z";
    const sign: Record<Isle["size"], string> = { p: "M-8 9V-9M-8-9H8L4-4L8 1H-8", w: "M0-10L8 5H-8ZM0 5V10", v: house, s: small, m: "M-13 8V0L-7-6L-1 0V8ZM2 8V-10H12V8Z", l: tall, x: "M-22 9V-3H-14V9ZM-12 9V-11H-4V9ZM-2 9V-17H7V9ZM9 9V-8H16V9ZM18 9V-2H24V9Z" };
    const reach: Record<Isle["size"], number> = { p: 20, w: 25, v: 19, s: 23, m: 27, l: 32, x: 38 };
    const mark = around.map((isle, i) => {
      const [x, y] = at(isle, i);
      const r = reach[isle.size];
      return `<path class="way" d="M200 150L${x} ${y}"/><polygon class="sand" points="${blot(x, y, isle.seed, r + 5)}"/><polygon class="land" points="${blot(x, y, isle.seed, r)}"/><path class="sign ${isle.size === "p" ? "pirates" : isle.size === "w" ? "wild" : ""}" transform="translate(${x} ${y})" d="${sign[isle.size]}"/>`;
    }).join("");
    const sheet = make("section", "vy-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "Seekarte");
    const head = make("header", "");
    const close = button("vy-x", "×", () => this.closeMap());
    close.setAttribute("aria-label", "Schließen");
    head.append(make("h2", "", "Seekarte"), close);
    const sea = make("div", "vy-sea");
    sea.innerHTML = `<svg viewBox="0 0 400 300" aria-hidden="true"><g class="waves">${Array.from({ length: 14 }, (_, i) => `<path d="M${(i * 97) % 380} ${20 + ((i * 53) % 265)}q5-5 10 0t10 0"/>`).join("")}</g>${mark}<polygon class="sand" points="${blot(200, 150, seed + 3, 37)}"/><polygon class="land" points="${blot(200, 150, seed + 3, 32)}"/><path class="home" d="M186 158V146H194V158ZM196 158V136H205V158ZM207 158V143H215V158Z"/></svg>`;
    sea.append(make("span", "vy-home", this.town || "Deine Stadt"));
    const card = make("div", "vy-card");
    const kept = make("div", "vy-kept");
    const choose = (isle: Isle): void => {
      this.picked = isle.seed;
      for (const el of sheet.querySelectorAll<HTMLElement>("[data-isle]")) el.setAttribute("aria-pressed", String(el.dataset.isle === String(isle.seed)));
      const info = isle.size === "p" ? ISLAND_INFO.pirates : ISLE_SIZES[isle.size];
      const stage = book.stage(isle);
      const text = make("div", "");
      text.append(make("h3", "", book.name(isle)), make("b", "", info.title), make("p", "", info.text + (stage > 0 ? ` Seit du sie kennst, ist sie gewachsen (Stufe ${stage} von ${ISLE_STAGES}).` : "")));
      const on = book.isKept(isle);
      const pin = button("vy-pin", on ? "Behalten ✓" : "Behalten", () => {
        if (!book.keep(isle, !on)) return this.tellMap(`Mehr als ${KEEP_MAX} Inseln passen nicht auf die Karte. Lass erst eine los.`);
        this.host.sound("click");
        this.paintMap();
      });
      pin.setAttribute("aria-pressed", String(on));
      const acts = make("div", "vy-acts");
      acts.append(button("vy-sail", "Hinfahren", () => this.sailIsle(isle)), pin);
      if (isle.size !== "p" && isle.size !== "w") acts.append(button("vy-pin", "Handeln", () => {
        this.host.sound("click");
        this.stall.show(true, "", { seed: isle.seed, name: book.name(isle) });
      }));
      card.replaceChildren(text, acts);
    };
    around.forEach((isle, i) => {
      const [x, y] = at(isle, i);
      const spot = button("vy-spot", book.name(isle), () => {
        this.host.sound("click");
        choose(isle);
      });
      spot.dataset.isle = String(isle.seed);
      spot.style.left = `${x / 4}%`;
      spot.style.top = `${y / 3}%`;
      if (isle.seen) spot.classList.add("seen");
      if (book.isKept(isle)) spot.classList.add("kept");
      sea.append(spot);
    });
    const away = book.kept.filter((isle) => !around.some((one) => one.seed === isle.seed));
    if (away.length) {
      kept.append(make("h3", "", `Behalten (${book.kept.length} von ${KEEP_MAX})`));
      for (const isle of away) {
        const one = button("vy-pin", book.name(isle), () => {
          this.host.sound("click");
          choose(isle);
        });
        one.dataset.isle = String(isle.seed);
        kept.append(one);
      }
    }
    const dice = make("div", "vy-dice");
    dice.append(button("vy-market", "Inseln neu würfeln", () => {
      book.roll();
      this.host.sound("splash");
      this.picked = book.near[0]!.seed;
      this.paintMap();
    }));
    if (book.kept.length) {
      const all = button("vy-market", "Alles neu", () => {
        if (!all.dataset.sure) {
          all.dataset.sure = "1";
          all.textContent = "Auch die behaltenen weg?";
          return;
        }
        book.roll(true);
        this.host.sound("splash");
        this.picked = book.near[0]!.seed;
        this.paintMap();
      });
      dice.append(all);
    }
    this.mapNote = make("p", "vy-foot", "Deine Stadt bleibt dabei unverändert. Würfeln kostet nichts.");
    this.mapNote.setAttribute("role", "status");
    const more = make("div", "vy-more");
    const market = button("vy-market", "Markt der Inseln", () => {
      this.host.sound("click");
      this.stall.show(false);
    });
    sheet.append(head, sea, card, kept, dice, this.mapNote, market, more);
    void this.host.others().then((islands) => {
      if (!islands.length) return;
      more.append(make("h3", "", "Inseln anderer Spieler"), make("p", "", "Fahr hin und schau dich um. Mitbauen darfst du, sobald es dir dort jemand erlaubt."));
      const list = make("div", "vy-list");
      for (const island of islands) {
        const tile = button("vy-other", "", () => {
          this.closeMap();
          this.host.visit(island.code);
        });
        tile.append(island.image ? Object.assign(new Image(), { src: island.image, alt: "", loading: "lazy" }) : make("i", ""));
        tile.append(make("b", "", island.name), make("small", "", island.note));
        list.append(tile);
      }
      more.append(list);
    }, () => undefined);
    const top = this.map.firstElementChild?.scrollTop ?? 0;
    this.map.replaceChildren(sheet);
    sheet.scrollTop = top;
    choose(book.find(this.picked) ?? around[0]!);
  }

  private tellMap(text: string): void { if (this.mapNote) this.mapNote.textContent = text; }

  /** Pirates are a small scene of their own, all else is a whole island on the server. Offline the two old scenes stay. */
  private sailIsle(isle: Isle): void {
    const book = this.book!;
    const scene = isle.size === "p" ? "pirates" : this.host.online() ? null : isle.size === "w" ? "wild" : isle.size === "v" ? "village" : undefined;
    if (scene === undefined) return this.tellMap("Zu dieser Stadt kommst du, sobald du online bist.");
    book.saw(isle.seed);
    if (scene) return this.sail({ id: book.near.indexOf(isle) < 0 ? 9 : book.near.indexOf(isle), kind: scene, name: book.name(isle), seed: isle.seed, angle: 0, far: 1 });
    this.closeMap();
    this.host.visit(book.code(isle));
  }

  closeMap(): void { this.map.hidden = true; }

  private sail(island: Neighbour): void {
    if (this.busy) return;
    this.busy = true;
    this.host.sound("splash");
    this.host.wipe(() => {
      this.busy = false;
      if (!this.mapOpen) return;
      this.closeMap();
      this.host.started();
      this.enter(island);
    });
  }

  enter(island: Neighbour): void {
    if (this.active) this.close();
    this.active = true;
    this.island = island;
    this.shape = new IslandShape(island.kind, island.seed);
    this.boat = new VoyageBoat(this.shape);
    this.boat.speed = 9;
    this.crew = island.kind === "pirates" ? new PirateCrew(this.shape, island.seed) : null;
    this.scene = new VoyageScene(this.host.renderer, this.host.low(), this.shape, island, neighbours(this.seed), this.host.avatar());
    this.opened = this.log.paid[island.id] === day();
    if (this.opened && island.kind === "pirates") this.scene.openChest();
    this.found = this.talked = 0;
    this.title.textContent = island.name;
    this.hud.hidden = false;
    this.scene.follow(this.boat, 0, true);
    this.say(coarse() ? "Fahr mit dem Knopf zur Insel. Am Ufer kannst du anlegen." : "W Gas · A und D lenken · S zurück · E am Ufer anlegen", 7);
    this.refresh();
  }

  private say(text: string, seconds = 4): void {
    this.note.textContent = text;
    this.note.hidden = false;
    this.noteLeft = seconds;
  }

  /** Get off where the boat touches the beach. */
  land(): void {
    const at = this.boat?.landing();
    if (!at || !this.scene || !this.island || this.walk.active) return;
    this.boat!.speed = 0;
    this.keys.clear();
    this.scene.aboard(false);
    this.host.sound("click");
    this.walk.enter(at.x, at.z, Math.atan2(at.x, at.z));
    if (!this.log.seen.includes(this.island.id)) {
      this.log.seen.push(this.island.id);
      writeLog(this.seed, this.log, localStorage);
    }
    const kind = this.island.kind;
    const jump = coarse() ? "" : " Leertaste springt.";
    this.say(kind === "pirates" ? (coarse() ? "Zur Lichtung in der Mitte! Mit „Werfen“ triffst du die Bande." : "Zur Lichtung in der Mitte! Klick wirft Farbbeutel, Leertaste springt.")
      : kind === "village" ? `Das Dorf liegt auf der Lichtung in der Mitte.${jump}` : `Finde sechs Muscheln am Strand. Tiere laufen weg, wenn du zu nah kommst.${jump}`, 7);
    this.refresh();
  }

  private board(): void {
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    this.scene?.aboard(true);
    // Bow towards the open sea
    if (this.boat) this.boat.yaw = Math.atan2(-this.boat.x, -this.boat.z);
    if (this.boat) this.scene?.follow(this.boat, 0, true);
    this.host.sound("click");
    this.refresh();
  }

  private throwBall(): void {
    if (!this.crew || !this.walk.active || performance.now() < this.nextThrow || this.crew.left === 0) return;
    this.nextThrow = performance.now() + 420;
    this.host.sound("throw");
    this.crew.throwAt(this.walk.x, this.walk.y + 1.5, this.walk.z, this.walk.yaw, this.walk.pitch);
  }

  private pay(amount: number, text: string): void {
    const first = this.log.paid[this.island!.id] !== day();
    this.log.paid[this.island!.id] = day();
    writeLog(this.seed, this.log, localStorage);
    const got = first ? this.host.pay(amount) : 0;
    this.host.sound(got > 0 ? "cash" : "win");
    this.say(got > 0 ? `${text} +${got} Taler` : text, 6);
  }

  /** What is right in front of the feet. */
  private near(): { key: string; text: string; run(): void } | null {
    const { scene, island, boat, walk } = this;
    if (!scene || !island || !boat) return null;
    const close = (at: { x: number; z: number }, r: number): boolean => Math.hypot(at.x - walk.x, at.z - walk.z) < r;
    if (island.kind === "village" && close(scene.trader, 3.4)) return { key: "talk", text: this.log.paid[island.id] === day() ? "Handeln" : "Reden", run: () => this.talk() };
    if (island.kind === "pirates" && !this.opened && close(scene.chestAt, 3)) {
      return this.crew!.left > 0 ? { key: "shut", text: "Erst die Bande vertreiben", run: () => undefined } : { key: "chest", text: "Schatz öffnen", run: () => {
        this.opened = true;
        scene.openChest();
        this.pay(REWARD.chest, "Der Schatz gehört dir!");
      } };
    }
    const shell = scene.shells.findIndex((s) => close(s, 2));
    if (shell >= 0) return { key: `shell${shell}`, text: "Muschel aufheben", run: () => {
      scene.takeShell(shell);
      this.found += 1;
      if (scene.shells.length === 0) this.pay(REWARD.shells, "Alle Muscheln gefunden!");
      else this.host.sound("click");
      this.refresh();
    } };
    return close(boat, 20) && close(this.shape!.ashore(boat.x, boat.z), 7) ? { key: "boat", text: "Ins Boot", run: () => this.board() } : null;
  }

  private talk(): void {
    if (this.log.paid[this.island!.id] !== day()) this.pay(REWARD.gift, "„Willkommen in unserem Dorf! Hier, ein kleines Geschenk. Sprich mich noch mal an, dann handeln wir.“");
    else {
      this.host.sound("click");
      this.keys.clear();
      if (document.pointerLockElement) document.exitPointerLock();
      this.stall.show(true, TALK[this.talked % TALK.length]);
      this.talked += 1;
    }
  }

  private act(): void {
    this.near()?.run();
    this.offerKey = "";
    this.walk.offer("");
  }

  private refresh(): void {
    const foot = this.walk.active;
    this.hud.dataset.view = foot ? "foot" : "boat";
    const kind = this.island?.kind;
    const gang = this.crew?.left ?? 0;
    const text = !foot ? ISLAND_INFO[kind ?? "wild"].title
      : kind === "pirates" ? (gang > 0 ? `Bande ${gang} von ${PIRATES.count} · Mut ${"●".repeat(Math.max(0, this.crew!.lives))}${"○".repeat(PIRATES.lives - Math.max(0, this.crew!.lives))}` : this.opened ? "Der Schatz ist gehoben" : "Die Bande ist weg. Hol den Schatz!")
        : kind === "wild" ? (this.scene!.shells.length > 0 ? `Muscheln ${this.found} von ${this.found + this.scene!.shells.length}` : "Alle Muscheln gefunden") : "Händlerdorf";
    if (this.state.textContent !== text) this.state.textContent = text;
    this.toss.hidden = !foot || kind !== "pirates" || gang === 0;
  }

  /** Hit too often: everybody is friendly again and you wake up at the boat. */
  private wake(): void {
    const at = this.shape!.ashore(this.boat!.x, this.boat!.z);
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    this.walk.enter(at.x, at.z, Math.atan2(at.x, at.z));
    this.crew!.again();
    this.say("Von oben bis unten bunt! Du bist wieder am Boot. Gleich noch mal?", 6);
  }

  frame(dt: number): void {
    const { scene, boat } = this;
    if (!scene || !boat) return;
    const on = (...codes: string[]): number => (codes.some((code) => this.keys.has(code)) ? 1 : 0);
    if (this.walk.active) {
      this.walk.update(dt);
      if (!this.scene) return;
      const found = this.near();
      if ((found?.key ?? "") !== this.offerKey) {
        this.offerKey = found?.key ?? "";
        this.walk.offer(found?.text ?? "");
      }
    } else {
      const steer = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") || this.stick.x;
      const gas = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") || this.stick.y;
      boat.step(dt, steer, gas);
      scene.follow(boat, dt);
      const can = !!boat.landing() && Math.abs(boat.speed) < 9;
      if (this.go.hidden === can) this.go.hidden = !can;
      if (can && !this.go.textContent) this.go.textContent = coarse() ? "Anlegen" : "Anlegen (E)";
    }
    const me = this.walk.active ? { x: this.walk.x, y: this.walk.y, z: this.walk.z } : null;
    if (this.crew) {
      for (const news of this.crew.step(Math.min(dt, 0.05), me, (x, z) => scene.blocked(x, z))) {
        if (news.splat) scene.splat(news.splat.x, news.splat.y, news.splat.z, news.splat.mine);
        if (news.gaveUp !== undefined) {
          this.host.sound(news.won ? "win" : "hit");
          this.say(news.won ? "Die Bande ist weg! Die Kiste steht am Lager." : "Einer gibt auf und rennt davon!", 4);
        }
        if (news.hitMe) {
          this.host.sound("hit");
          this.paint.classList.remove("on");
          void this.paint.offsetWidth;
          this.paint.classList.add("on");
        }
      }
      if (this.crew.lives <= 0) this.wake();
      scene.paintGang(this.crew.pirates, dt);
      scene.paintBalls(this.crew.balls);
    }
    if (this.noteLeft > 0) {
      this.noteLeft -= dt;
      if (this.noteLeft <= 0) this.note.hidden = true;
    }
    this.refresh();
    scene.update(dt, this.host.canvas.clientWidth, this.host.canvas.clientHeight, boat, me);
    scene.render();
  }

  exit(): void {
    if (!this.active) return;
    this.close();
    this.host.left();
  }

  private close(): void {
    this.active = false;
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    this.keys.clear();
    this.stall.close();
    this.hud.hidden = true;
    this.offerKey = "";
    this.scene?.dispose();
    this.scene = null;
    this.crew = null;
  }
}
