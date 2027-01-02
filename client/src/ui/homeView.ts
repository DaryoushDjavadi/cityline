/** The own home from inside: walking through it, visiting friends and furnishing it from above. */
import type * as THREE from "three";
import {
  FIXED, HELPERS_MAX, UP, hasUpper, isOpen, isUp, solids, HOME_DOOR, HOME_FLOORS, HOME_PAPERS, HOME_STEP, HOME_WALLS, PIECES, PIECES_MAX, PIECE_PAINTS, freePaint, paintOf, RECIPES, recipeById, loot, hasMade, STATION_HOURS, STATION_LEVELS, stationCoins, stationRate, stationRoom, hangAt, shopItem, buildAnnex, homeBlocked, homeGround, homeKind, homeProblem, homeTitle, WALL_H, inPool, roomAt, snapHome,
  cleanHomeBall, cleanHomeGame, cleanHomeRoom, type CityState, type Home, type HomeKind, type HomePiece, type HomeRoom, type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { getAudioSettings, playRecord, playSfx, playSound, recordLevel } from "../audio/sfx.ts";
import { SONGS, songSeconds } from "../audio/songs.ts";
import { wallet } from "../game/wallet.ts";
import { hasPaint } from "../render/homeModels.ts";
import { HomePictures, HomeScene, paintHex } from "../render/homeScene.ts";
import { HomeParty } from "../render/homeParty.ts";
import { PeerFigures } from "../render/peerFigures.ts";
import { Ball, barAt, barPower, barWidth, hoopOf, SWEET, throwSpeed, type V3 } from "../walk/hoop.ts";
import { seatText, seatsOf } from "../walk/homeSeats.ts";
import { HomeFolks, type Housemate } from "../render/homeFolks.ts";
import { HomeCat, HomeDog } from "../render/homePet.ts";
import { choicesFor, NO_HONOURS, plateOf, type Honours } from "../render/trophies.ts";
import { HomeStairs } from "../walk/homeStairs.ts";
import { HomeGround } from "../walk/homeGround.ts";
import { SkateRide } from "../walk/skateRide.ts";
import { HomeWays } from "../walk/folkMind.ts";
import { GAME_TEXT, HomeGames, isGame } from "./homeGames.ts";
import { heartsText } from "./houseBoard.ts";
import { WalkMode } from "./walkMode.ts";
import { ColourMixer, cssHex } from "./colourMixer.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export type HomeRide = "car" | "pitbike" | "bmx" | "sled";
export interface HomeHost {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  city(): CityState;
  low(): boolean;
  night(): number;
  /** Draws the real town behind the garden, seen from this camera. false = not now. */
  around(scene: HomeScene): boolean;
  avatar(): AvatarConfig;
  sign(name: string): THREE.Sprite;
  save(home: Home): void;
  /** Gives a heart or takes it back, or only asks how many there are. */
  heart(cell: number, give: boolean): void;
  /** Names of the others in the city. */
  friends(): string[];
  /** Off with something from the garage. */
  ride(kind: HomeRide): void;
  left(): void;
  /** At the workbench or the stove, with what was caught. */
  craft(id: string): boolean;
  /** Residents who moved in here. */
  mates(home: Home): Housemate[];
  /** The talk with one of them. */
  talk(mate: Housemate): void;
  /** Who is being talked to, and the end of it. */
  talking(): string | null;
  hush(): void;
  /** To the friends in the same home. */
  tell(act: "room" | "ball" | "party" | "game", more?: object): void;
}

/** In a relayed figure: it walks in the home of this dwelling and not in the city. */
export const HOME_TAG = "Zuhause:";
const EYE = 1.7;
const mixButton = (what: string, hex: number | null): string => `<button type="button" class="mix" data-mixer="${what}" aria-label="Eigene Farbe" title="Eigene Farbe" aria-pressed="${hex !== null}"${hex === null ? "" : ` style="--c:${cssHex(hex)}"`}></button>`;
const RIDES: readonly [HomeRide, string][] = [["car", "Auto fahren"], ["pitbike", "Pitbike fahren"], ["bmx", "BMX fahren"], ["sled", "Schneemobil fahren"]];
type Tab = HomeKind["group"] | "farben" | "freunde" | "ausbau";
/** Four groups, and what is in them only after a tap. */
const GROUPS: readonly { name: string; tabs: readonly [Tab, string][] }[] = [
  { name: "Möbel", tabs: [["wohnen", "Wohnen"], ["schlafen", "Schlafen"], ["spass", "Spaß"], ["deko", "Deko"]] },
  { name: "Haus", tabs: [["farben", "Farben"], ["wand", "Wand"], ["ausbau", "Ausbau"]] },
  { name: "Draußen", tabs: [["garten", "Garten"], ["skate", "Skaten"]] },
  { name: "Mehr", tabs: [["werkstatt", "Werkstatt"], ["kino", "Kino"], ["freunde", "Freunde"]] },
];
const PAINTS = [["wand", "Wände"], ["muster", "Muster"], ["boden", "Boden"], ["fenster", "Vorhänge"]] as const;
const WORDS: Record<string, [on: string, off: string]> = { light: ["Licht aus", "Licht an"], screen: ["Ausschalten", "Einschalten"], fire: ["Feuer aus", "Feuer an"], music: ["Musik aus", "Musik an"], piano: ["Klavier spielen", "Klavier spielen"], taler: ["Taler-Station öffnen", "Taler-Station öffnen"], cook: ["Kochen", "Kochen"], craft: ["Basteln", "Basteln"], punch: ["Boxen", "Boxen"], cat: ["Katze streicheln", "Katze streicheln"], dog: ["Hund streicheln", "Hund streicheln"] };
/** Steps of the house in the order they are built; `h` is the field of the home that counts them. */
const STEPS: readonly { h: "annex" | "garage"; step: number; name: string; text: string }[] = [
  { h: "annex", step: 1, name: "Anbau", text: "Ein neues Zimmer neben dem Wohnzimmer" },
  { h: "annex", step: 2, name: "Großer Anbau", text: "Noch ein Zimmer dahinter" },
  { h: "garage", step: 1, name: "Werkstattboden", text: "Karierter Boden und Wabenlicht" },
  { h: "garage", step: 2, name: "Ständer und Hebebühne", text: "Crossmaschine, Rad und Auto stehen oben" },
  { h: "garage", step: 3, name: "Rennstall", text: "Leuchtstreifen, Zielflagge und roter Rand" },
];
const SWITCHES = new Set(["light", "screen", "fire"]);
const HOOP_REACH = 11;
const FLOOR_LOOK = ["#d2a05c", "#6d4534", "#c4644a", "#dcc6a6"];
const taler = (n: number): string => `<span class="coins">${n.toLocaleString("de-DE")}</span>`;
/** A phone, or a window as narrow as one: no keys in the hints there. */
const coarse = (): boolean => window.matchMedia("(pointer: coarse), (max-width: 560px)").matches;

export class HomeView {
  active = false;
  scene: HomeScene | null = null;
  readonly walk: WalkMode;
  readonly skate = new SkateRide();
  readonly place = new HomeGround();
  /** Whose home, and whether it is the own one. */
  home!: Home;
  mine = false;
  /** Own home, or a friend who may furnish. */
  may = false;
  private guest: { name: string; open: () => void; left: number } | null = null;
  private peers: PeerFigures | null = null;
  private pictures: HomePictures | null = null;
  private readonly hud = document.createElement("div");
  private tab: Tab = "wohnen";
  private chosen: HomePiece | null = null;
  /** Tapped once in the shop; the next tap buys. */
  private sure = "";
  private seen: unknown = null;
  private switching = false;
  private offerWait = 0;
  private offered: { piece?: HomePiece; ride?: HomeRide; out?: true; let?: true; rise?: true; throw?: true; skate?: true; mate?: Housemate; pet?: HomeDog | HomeCat } | null = null;
  private wet = false;
  /** What plays and which lamps are off: the same for everybody in here. */
  private room = { at: 0, song: -1, start: 0, party: false };
  private greetAt = 0;
  readonly games: HomeGames;
  private folks: HomeFolks | null = null;
  private readonly ways = new HomeWays();
  private pets: (HomeDog | HomeCat)[] = [];
  private honours: Honours = NO_HONOURS;
  private matesKey = "";
  /** So long the view still turns to whoever talks. */
  private talkTurn = 1.2;
  private matesWait = 0;
  private readonly known = new Set<string>();
  private levelWait = 0;
  /** Throwing at a basket: the bar runs, then the ball flies. */
  private hoop: { piece: HomePiece; bar: number | null; streak: number; hits: number; best: number; wait: number } | null = null;
  private readonly flying = new Map<string, { ball: Ball; name: string }>();
  private saveAt = 0;
  private dirty = false;
  private noteLeft = 0;
  private readonly past: string[] = [];
  private readonly fingers = new Map<number, { x: number; y: number; button: number }>();
  private moved = 0;
  private pinch: { apart: number; turn: number } | null = null;
  private drag: { piece: HomePiece; dx: number; dz: number; from: { x: number; z: number }; before: string } | null = null;
  private readonly off: (() => void)[] = [];
  private stopWallet: (() => void) | null = null;

  private readonly stairs = new HomeStairs();

  constructor(private readonly host: HomeHost) {
    this.walk = new WalkMode({
      canvas: () => host.canvas, ended: () => { if (!this.switching) this.exit(); }, eye: EYE, speed: 4.2,
      blocked: (x, z) => homeBlocked(x, z, solids(this.home)),
      groundY: homeGround,
      parkour: this.place,
      footing: (x, z) => (inPool(x, z) ? "stepWater" : !isOpen(roomAt(x, z)) ? (this.home.floor < 2 ? "stepWood" : "stepStreet") : isUp(x) || z > -7.6 && x < 3.4 && x > -9.4 ? "stepWood" : "stepGrass"),
      pose: (x, y, z, yaw, pitch) => this.scene?.pose(x, y, z, yaw, pitch),
      rescue: (x, z) => this.freeSpot(x, z),
      pick: (x, y) => this.tapped(x, y),
      solid: (x, z, y) => {
        const seat = this.walk?.seat;
        return homeBlocked(
          x,
          z,
          (this.stairs.climbing ? this.home.pieces : solids(this.home)).filter((piece) => {
            const k = homeKind(piece.k)!;
            if (k.h <= y - 0.15 || piece.k === "korb") return false;
            if (seat && Math.hypot(piece.x - seat.x, piece.z - seat.z) < Math.max(k.w, k.d) * 0.75 + 0.4) return false;
            return true;
          }),
          0.12,
        );
      },
      rail: (dt, at, go) => (hasUpper(this.home) ? this.stairs.step(dt, at, go) : null),
      roof: (x, z) => (this.stairs.climbing || isOpen(roomAt(x, z)) ? Infinity : WALL_H - 0.22),
      body: () => (this.scene ? { parent: this.scene.people, avatar: host.avatar() } : null),
      gestures: true,
      onOffer: () => this.takeOffer(),
    }, "home");
    this.hud.id = "home-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = `
      <div class="hm-veil" aria-hidden="true"></div>
      <div class="hm-plate"><b></b><span></span></div>
      <div class="hm-top"><button type="button" class="hm-edit" data-act="edit" title="Einrichten (B)">Einrichten</button></div>
      <button type="button" class="hm-heart" data-act="heart" hidden></button>
      <div class="hm-head"><span class="hm-coins"></span><button type="button" class="hm-undo" data-act="undo">Zurück</button><button type="button" class="hm-done" data-act="edit">Fertig</button></div>
      <p class="hm-say" role="status"></p>
      <div class="hm-ring" role="alert" hidden><b></b><button type="button" data-act="let">Aufmachen</button><button type="button" data-act="later">Gerade nicht</button></div>
      <div class="hm-music" role="dialog" aria-label="Musik" hidden></div>
      <div class="hm-card-box" role="dialog" hidden></div>
      <div class="hm-throw" hidden><b></b><div class="hm-bar"><i></i><u></u></div></div>
      <div class="hm-tools" hidden><b></b><div class="hm-paints"></div><button type="button" data-act="turn">Drehen</button><button type="button" data-act="other">Anderes</button><button type="button" data-act="away">Weg</button></div>
      <div class="hm-shop"><div class="hm-tabs"></div>
        <div class="hm-list" role="tabpanel"></div></div>`;
    this.hud.append(this.mixer.root);
    document.body.append(this.hud);
    // The tools for a piece stand right above the menu, however tall it is
    new ResizeObserver(() => this.hud.style.setProperty("--shop", `${this.el(".hm-shop").offsetHeight}px`)).observe(this.el(".hm-shop"));
    this.games = new HomeGames({
      scene: () => this.scene!,
      tell: (message) => host.tell("game", message),
      say: (text, seconds) => this.say(text, seconds),
      left: () => {
        delete this.hud.dataset.game;
        if (this.active && !this.editing) this.toWalk(this.back.x, this.back.z, this.back.yaw);
      },
    }, this.hud);
    this.hud.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string): T { return this.hud.querySelector<T>(selector)!; }
  /** The game at the table, "" = none. */
  get playing(): string { return this.games.active ? this.games.piece.k : ""; }
  get editing(): boolean { return this.scene?.editing ?? false; }

  enter(home: Home, mine: boolean, may: boolean, honours: Honours): void {
    if (this.active) this.close();
    this.active = true;
    this.mine = mine;
    this.may = may;
    this.guest = null;
    this.home = structuredClone(home);
    this.seen = home;
    this.chosen = null;
    this.past.length = 0;
    this.dirty = false;
    this.wet = false;
    this.scene = new HomeScene(this.host.renderer, this.host.low(), this.host.avatar());
    this.scene.setNight(this.host.night());
    this.scene.sync(this.home);
    this.room = { at: 0, song: -1, start: 0, party: false };
    this.known.clear();
    this.hoop = null;
    this.flying.clear();
    this.applyRoom([]);
    this.paintMusic(false);
    this.honours = honours;
    this.ownRow = null;
    this.scene.decorate(honours, this.home);
    this.peers = new PeerFigures((name) => this.host.sign(name), () => null);
    this.scene.people.add(this.peers.group);
    this.folks = new HomeFolks((name) => this.host.sign(name));
    this.scene.below.add(this.folks.group);
    this.matesKey = "";
    this.settle();
    this.hud.hidden = false;
    this.el(".hm-edit").hidden = !may;
    this.el(".hm-plate b").textContent = homeTitle(home, mine ? home.owner : null);
    this.el(".hm-heart").hidden = true;
    this.host.heart(home.cell, false);
    this.listen();
    this.stopWallet = wallet.watch(() => { if (this.editing) this.paint(); });
    // Guests come in beside the host, never inside them
    const spots = [[0, 0], [-1.4, -0.2], [-0.7, -0.9], [0.7, -0.9], [1.4, -0.2]] as const;
    const free = spots.slice(mine ? 0 : 1).filter(([x, z]) => !homeBlocked(HOME_DOOR.x + x, HOME_DOOR.z + z, solids(this.home!)));
    const [dx, dz] = (mine ? free[0] : free[Math.floor(Math.random() * free.length)]) ?? spots[0];
    this.toWalk(HOME_DOOR.x + dx, HOME_DOOR.z + dz, HOME_DOOR.yaw);
    this.paint();
  }

  /** The home as the city knows it now. */
  sync(home: Home): void {
    if (home === this.seen || !this.scene) return;
    this.seen = home;
    // While furnishing the own hand decides
    if (this.editing || this.dirty || this.games.active) return;
    const before = JSON.stringify(this.home);
    if (before === JSON.stringify(home)) return;
    const name = (piece: HomePiece): string => `${piece.k}|${piece.x}|${piece.z}`;
    const off = new Set(this.offList().map((i) => name(this.home.pieces[i]!)));
    this.home = structuredClone(home);
    this.scene.sync(this.home);
    this.place.learn(solids(this.home));
    this.applyRoom(this.home.pieces.flatMap((piece, i) => (off.has(name(piece)) ? [i] : [])));
  }

  /** Housemates and dogs, after moving in and after every change of the furniture. */
  private settle(): void {
    const { scene, folks } = this;
    if (!scene || !folks) return;
    const mates = this.host.mates(this.home);
    const key = `${mates.map((mate) => `${mate.id}${mate.dear ? "+" : ""}`)}|${this.home.pieces.map((piece) => `${piece.k}${piece.x},${piece.z},${piece.r},${piece.c}`)}`;
    if (key === this.matesKey) return;
    this.matesKey = key;
    // Housemates and dogs stay on the ground floor; a basket upstairs has a sleeping dog
    const down = solids(this.home).filter((piece) => !isUp(piece.x));
    folks.set(mates, down);
    const baskets = down.filter((piece) => piece.k === "hund" || piece.k === "katze");
    if (baskets.length) this.ways.learn(down);
    for (const pet of this.pets.splice(0)) pet.dispose();
    for (const basket of baskets) {
      scene.rest(basket, false);
      const fur = basket.c ? paintOf(basket.c) : basket.k === "hund" ? 0xc98a4e : 0xe08a45;
      const pet = basket.k === "hund" ? new HomeDog(basket, fur, scene.paint, this.ways) : new HomeCat(basket, fur, scene.paint, this.ways, () => this.home.pieces.filter((piece) => !isUp(piece.x)));
      scene.below.add(pet.root);
      this.pets.push(pet);
    }
  }

  private frameFolks(dt: number): void {
    this.matesWait -= dt;
    if (this.matesWait <= 0 && !this.editing) {
      this.matesWait = 1;
      this.settle();
    }
    const { folks } = this;
    if (!folks || this.editing) return;
    const me = this.games.active ? this.back : this.walk;
    const with_ = this.host.talking();
    if (with_) {
      folks.talkTo(with_, 0.6);
      const mate = folks.list.find((one) => one.mate.id === with_);
      if (!mate || Math.hypot(mate.x - me.x, mate.z - me.z) > 4) this.host.hush();
      else if ((this.talkTurn -= dt) > 0) this.walk.turnTo(mate.x, mate.z, -0.12, dt);
    }
    else this.talkTurn = 1.2;
    const night = this.host.night() > 0.5;
    folks.update(dt, this.room.party && this.room.song >= 0, night, me);
    for (const pet of this.pets) pet.update(dt, me, night);
  }

  /** How many hearts this home got today, and whether one is from here. */
  hearts(cell: number, n: number, on: boolean): void {
    if (!this.active || this.home.cell !== cell) return;
    const heart = this.el<HTMLButtonElement>(".hm-heart");
    heart.hidden = this.mine && n === 0;
    heart.disabled = this.mine;
    heart.setAttribute("aria-pressed", String(on));
    heart.textContent = this.mine || on ? `♥ ${heartsText(n)}` : n ? `♡ Herz geben · ${n}` : "♡ Herz geben";
  }

  /** New records: the shelf and the walls show them. */
  show(honours: Honours): void {
    this.honours = honours;
    this.scene?.decorate(honours, this.home);
  }

  private toWalk(x: number, z: number, yaw: number): void {
    this.stairs.leave();
    this.place.learn(solids(this.home));
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    if (this.games.active) this.games.close(true);
    const at = this.freeSpot(x, z) ?? { x, z };
    this.walk.enter(at.x, at.z, yaw);
    this.walk.say(coarse() ? "Links laufen · rechts springen · Sachen antippen" : "WASD laufen · Leertaste springen");
  }

  private freeSpot(x: number, z: number): { x: number; z: number } | null {
    for (let r = 0; r < 9; r += 0.3) for (let a = 0; a < 6.28; a += r ? Math.min(1.5, 0.35 / r) : 7) {
      const spot = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
      if (isUp(spot.x) === isUp(x) && !homeBlocked(spot.x, spot.z, solids(this.home))) return spot;
    }
    return null;
  }

  // ------------------------------------------------------------ walking

  private lookForOffer(dt: number): void {
    this.offerWait -= dt;
    if (this.offerWait > 0) return;
    this.offerWait = 0.2;
    if (this.host.talking()) {
      this.offered = null;
      return this.walk.offer(null);
    }
    const { x, z, yaw } = this.walk;
    let best = 1.5;
    this.offered = null;
    if (this.walk.seat) {
      this.offered = { rise: true };
      return this.walk.offer(this.walk.seat.pose === "chair" ? "Aufstehen" : "Hochkommen");
    }
    if (this.hoop) {
      this.offered = { throw: true };
      return this.walk.offer(this.hoop.bar === null ? "Werfen" : "Loslassen");
    }
    let text: string | null = null;
    /** Distance to the edge; what lies behind the back counts as farther away. */
    const near = (box: { x0: number; z0: number; x1: number; z1: number }): number => {
      const dx = Math.max(box.x0 - x, 0, x - box.x1);
      const dz = Math.max(box.z0 - z, 0, z - box.z1);
      const [mx, mz] = [(box.x0 + box.x1) / 2 - x, (box.z0 + box.z1) / 2 - z];
      const ahead = (-Math.sin(yaw) * mx - Math.cos(yaw) * mz) / (Math.hypot(mx, mz) || 1);
      return Math.hypot(dx, dz) + (ahead < 0.2 ? 0.8 : 0);
    };
    RIDES.forEach(([ride, name], i) => {
      const d = near(FIXED[i]!);
      if (d < best) { best = d; this.offered = { ride }; text = name; }
    });
    for (const piece of this.home.pieces) {
      const kind = homeKind(piece.k);
      const words = kind?.use && WORDS[kind.use];
      const seat = kind && seatText(kind.id);
      if (!kind || (!words && !seat && piece.k !== "korb" && !isGame(kind.id))) continue;
      const half = Math.max(kind.w, kind.d) / 2;
      const d = near({ x0: piece.x - half, x1: piece.x + half, z0: piece.z - half, z1: piece.z + half });
      if (d < best) {
        if (seat && !this.freeSeat(piece)) continue;
        best = d;
        this.offered = { piece };
        text = kind.use === "music" ? "Musik" : isGame(kind.id) ? GAME_TEXT[kind.id] : words ? words[this.scene!.isOn(piece) ? 0 : 1] : seat ?? "Körbe werfen";
      }
    }
    for (const { mate, x: mx, z: mz, doing } of this.folks?.list ?? []) {
      const d = near({ x0: mx - 0.2, x1: mx + 0.2, z0: mz - 0.2, z1: mz + 0.2 }) - 0.35;
      if (d < best && this.host.talking() !== mate.id) {
        best = d;
        this.offered = { mate };
        text = `${doing?.what === "cook" ? "Beim Kochen: " : ""}Mit ${mate.name.split(" ")[0]} reden`;
      }
    }
    for (const pet of this.pets) {
      const { x: px, z: pz } = pet.root.position;
      const d = near({ x0: px - 0.1, x1: px + 0.1, z0: pz - 0.1, z1: pz + 0.1 });
      // It is always close: everything else goes first
      if (!text && d < 1.1) { this.offered = { pet }; text = pet instanceof HomeDog ? "Hund streicheln" : "Katze streicheln"; }
    }
    if (!text && roomAt(x, z)?.id === "garden" && this.home.pieces.some((piece) => homeKind(piece.k)?.group === "skate")) { this.offered = { skate: true }; text = "Skateboard fahren"; }
    if (z > 8.7 && x > -0.4 && x < 1.7 && Math.cos(yaw) < 0) { this.offered = { out: true }; text = "Rausgehen"; }
    if (this.guest) { this.offered = { let: true }; text = `${this.guest.name} hereinlassen`; }
    this.walk.offer(text);
  }

  get isUpstairs(): boolean { return isUp(this.walk.x); }

  private takeOffer(): void {
    const offer = this.offered;
    if (offer?.rise) this.walk.rise();
    else if (offer?.throw) this.throwBall();
    else if (offer?.mate) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.host.talk(offer.mate);
    } else if (offer?.pet) this.stroke(offer.pet);
    else if (offer?.piece) this.use(offer.piece);
    else if (offer?.ride) this.leaveFor(offer.ride);
    else if (offer?.skate) this.startSkate();
    else if (offer?.out) this.exit();
    else if (offer?.let) this.letIn();
    this.offerWait = 0;
  }

  /** Somebody stands at the door. */
  ring(name: string, open: () => void): void {
    playSound("bell");
    this.guest = { name, open, left: 25 };
    this.paintGuest();
  }

  /** On the board through the own garden. */
  private startSkate(): void {
    const { scene, walk } = this;
    if (!scene) return;
    const { x, z, yaw } = walk;
    this.switching = true;
    walk.exit();
    this.switching = false;
    this.place.learn(solids(this.home));
    scene.riding = true;
    // On foot yaw 0 looks along -z, the board counts from +z
    const back = (): void => {
      if (!this.scene) return;
      this.scene.riding = false;
      this.toWalk(this.skate.body.x, this.skate.body.z, this.skate.body.yaw + Math.PI);
    };
    this.skate.begin(scene.scene, scene.camera, this.host.city(), { x, z, yaw: yaw + Math.PI }, { place: this.place.forBoard, avatar: this.host.avatar(), onStop: back, onDismount: back });
  }

  private letIn(): void {
    this.guest?.open();
    if (this.guest) playSfx("toggle");
    this.guest = null;
    this.paintGuest();
  }

  private paintGuest(): void {
    this.el(".hm-ring").hidden = !this.guest;
    if (this.guest) this.el(".hm-ring b").textContent = `${this.guest.name} klingelt`;
  }

  private leaveFor(ride: HomeRide): void {
    this.close();
    this.host.left();
    this.host.ride(ride);
  }

  private use(piece: HomePiece): void {
    const use = homeKind(piece.k)?.use;
    if (!this.scene) return;
    if (seatText(piece.k)) {
      const seat = this.freeSeat(piece);
      if (!seat || Math.hypot(seat.x - this.walk.x, seat.z - this.walk.z) > 4) return;
      this.hoop = null;
      this.walk.sit(seat);
      if (piece.k === "whirlpool") playSfx("splash");
      else playSound("tap");
      this.offerWait = 0;
      return;
    }
    if (piece.k === "korb") return this.startHoop(piece);
    if (isGame(piece.k)) return this.playGame(piece);
    if (!use) return;
    if (use === "music") {
      if (document.pointerLockElement) document.exitPointerLock();
      playSound("tap");
      return this.paintMusic(true);
    }
    if (use === "taler" || use === "cook" || use === "craft") {
      if (!this.may && use !== "taler") return;
      if (use === "taler" && !this.mine) return void this.say("Hier kann nur leeren, wer hier wohnt.");
      if (document.pointerLockElement) document.exitPointerLock();
      playSound("tap");
      return this.showBox(piece);
    }
    const on = this.scene.use(piece);
    if (SWITCHES.has(use)) this.shareRoom();
    if (use === "light" && piece.k === "disco") this.say(on ? "Die Discokugel dreht sich." : "", 2);
    if (use === "piano") playSound("piano");
    else if (use === "punch") playSfx("punch");
    else if (use === "cat" && isUp(piece.x)) playSound("meow");
    else if (use === "dog" || use === "cat") this.pets.filter((pet) => pet.basket === piece).forEach((pet) => this.stroke(pet));
    else playSound("tap");
  }

  // ------------------------------------------------------------ machine, workbench and stove

  private box: HomePiece | null = null;
  private boxAt = 0;
  private showBox(piece: HomePiece | null): void {
    this.box = piece;
    const box = this.el(".hm-card-box");
    box.hidden = !piece;
    if (!piece) return;
    const use = homeKind(piece.k)!.use;
    const head = (title: string, more: string): string => `<header><b>${title}</b>${more}<button type="button" data-act="closebox" aria-label="Schließen">×</button></header>`;
    if (use === "taler") {
      const station = wallet.station ?? { level: 1, since: Date.now() };
      const [got, room] = [stationCoins(station, Date.now()), stationRoom(station.level)];
      const next = STATION_LEVELS[station.level];
      box.innerHTML = `${head("Taler-Station", `<span>Stufe ${station.level} von ${STATION_LEVELS.length}</span>`)}
        <div class="hm-fill" style="--f:${got / room}"><i></i><b>${got} von ${room}</b></div>
        <p>${stationRate(station.level)} Taler in der Stunde, auch wenn du nicht spielst. Nach ${STATION_HOURS} Stunden ist sie voll.</p>
        <div class="hm-acts"><button type="button" data-act="take"${got < 1 ? " disabled" : ""}>Abholen</button>${next ? `<button type="button" data-act="up"${wallet.coins + got < next.price ? " disabled" : ""}>Ausbauen auf ${next.hour} pro Stunde ${taler(next.price)}</button>` : ""}</div>`;
      return;
    }
    const place = use === "cook" ? "kitchen" : "bench";
    const progress = this.host.city().progress;
    const has = loot(progress);
    const many = (n: number, one: string): string => `${n} ${one}`;
    box.innerHTML = `${head(place === "kitchen" ? "Küche" : "Werkbank", `<span>${many(has.fish, "Fisch")} · ${many(has.game, "Wild")}</span>`)}
      <div class="hm-recipes">${RECIPES.filter((recipe) => recipe.at === place).map((recipe) => {
        const made = hasMade(progress, recipe);
        const costs = [recipe.fish ? many(recipe.fish, "Fisch") : "", recipe.game ? many(recipe.game, "Wild") : ""].filter(Boolean).join(" + ");
        return `<button type="button" data-craft="${recipe.id}"${made || has.fish < recipe.fish || has.game < recipe.game ? " disabled" : ""}><b>${recipe.name}</b><span>${recipe.text}</span><i>${made ? "Hast du" : costs}</i></button>`;
      }).join("")}</div><p>Fisch bekommst du beim Angeln, Wild beim Jagen.</p>`;
  }

  private make(id: string): void {
    const recipe = recipeById(id);
    if (!recipe || !this.host.craft(id)) return void this.say("Dafür reicht es noch nicht.");
    if (recipe.meal) {
      wallet.treat(recipe.meal.minutes, recipe.meal.more);
      this.say(`${recipe.name}: ${recipe.text}`);
    } else this.say(`${recipe.name} ist fertig.`);
    playSfx("upgrade");
    this.showBox(this.box);
  }

  private useStation(act: "take" | "up"): void {
    if (wallet.useStation(act).result !== "ok") return;
    playSfx(act === "up" ? "upgrade" : "cash");
    if (act === "up") this.stationLevel();
    this.showBox(this.box);
  }
  /** The model shows how far it is; the others see that too. */
  private stationLevel(): void {
    const n = (wallet.station?.level ?? 1) - 1;
    const old = this.home.pieces.filter((piece) => piece.k === "station" && (piece.n ?? 0) !== n);
    if (!this.mine || !old.length) return;
    for (const piece of old) piece.n = n;
    this.changed();
  }

  private stroke(pet: HomeDog | HomeCat): void {
    pet.pet();
    playSound(pet instanceof HomeDog ? "dog" : "meow");
  }

  /** The nearest place on it where nobody sits. */
  private freeSeat(piece: HomePiece): ReturnType<typeof seatsOf>[number] | null {
    const { x, z } = this.walk;
    return seatsOf(piece).filter((seat) => !this.peers?.near(seat.x, seat.z, 0.4).length && !this.folks?.list.some((one) => Math.hypot(one.x - seat.x, one.z - seat.z) < 0.4)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  }

  // ------------------------------------------------------------ music and party

  private offList(): number[] {
    return this.home.pieces.flatMap((piece, i) => (SWITCHES.has(homeKind(piece.k)?.use ?? "") && !this.scene!.isOn(piece) ? [i] : []));
  }

  private applyRoom(off: readonly number[]): void {
    const scene = this.scene;
    if (!scene) return;
    const { song, start, party } = this.room;
    let turns = song >= 0;
    this.home.pieces.forEach((piece, i) => {
      const use = homeKind(piece.k)?.use ?? "";
      if (SWITCHES.has(use)) scene.setOn(piece, !off.includes(i));
      if (use === "music") { scene.setOn(piece, turns); turns = false; }
    });
    playRecord(song, start);
    this.levelWait = 0;
    const on = party && song >= 0;
    scene.setParty(on ? SONGS[song]! : null);
    if (on) scene.party.start(this.home.cell + 1, this.host.low() ? 3 : 5, (x, z) => !homeBlocked(x, z, this.home.pieces, 0.45));
    else scene.party.stop();
  }

  /** Own change: for everybody in the home. */
  private shareRoom(): void {
    this.room.at = Math.max(this.room.at + 1, Date.now());
    this.sendRoom();
  }
  private sendRoom(): void {
    const { at, song, start, party } = this.room;
    this.host.tell("room", { at, song, pos: Math.round(Date.now() - start) / 1000, party, off: this.offList() } satisfies HomeRoom);
  }

  /** From a friend in the same home. */
  receive(id: string, name: string, act: string, body: unknown): void {
    if (!this.scene) return;
    if (act === "room") {
      const room = cleanHomeRoom(body);
      if (!room || room.at <= this.room.at) return;
      const news = room.party && !this.room.party ? `${name} macht Party!` : room.song >= 0 && room.song !== this.room.song ? `${name} legt „${SONGS[room.song]?.name ?? "Musik"}“ auf.` : "";
      this.room = { at: room.at, song: SONGS[room.song] ? room.song : -1, start: Date.now() - room.pos * 1000, party: room.party };
      this.applyRoom(room.off);
      if (news) this.say(news);
      this.paintMusic(!this.el(".hm-music").hidden);
    } else if (act === "game") {
      const message = cleanHomeGame(body);
      const piece = message && this.home.pieces[message.piece];
      if (message && piece) this.games.receive(id, name, message, homeKind(piece.k)!.name);
    } else if (act === "ball") {
      const shot = cleanHomeBall(body);
      const piece = shot && this.home.pieces[shot.hoop];
      if (!shot || piece?.k !== "korb") return;
      const [x, y, z, vx, vy, vz] = shot.ball as [number, number, number, number, number, number];
      this.flying.set(id, { ball: new Ball({ x, y, z }, { x: vx, y: vy, z: vz }, hoopOf(piece), this.hard), name });
    }
  }

  private play(song: number): void {
    if (!this.scene) return;
    this.room.song = song;
    this.room.start = Date.now();
    if (song < 0) this.room.party = false;
    this.applyRoom(this.offList());
    this.shareRoom();
    this.paintMusic(true);
  }

  private setParty(on: boolean): void {
    this.room.party = on;
    if (on && this.room.song < 0) {
      this.room.song = 0;
      this.room.start = Date.now();
    }
    // The mirror ball belongs to it
    if (on) for (const piece of this.home.pieces) if (piece.k === "disco") this.scene!.setOn(piece, true);
    this.applyRoom(this.offList());
    this.shareRoom();
    if (on) playSfx("achievement");
    this.paintMusic(true);
    if (on && !this.home.pieces.some((piece) => piece.k === "disco")) this.say("Mit einer Discokugel wird es noch bunter.", 6);
  }

  private paintMusic(open: boolean): void {
    const box = this.el(".hm-music");
    box.hidden = !open;
    if (!open) return;
    const { song, party } = this.room;
    const others = this.host.friends().length > 0;
    box.innerHTML = `<header><b>Musik</b><button type="button" data-act="shut" aria-label="Schließen">×</button></header>
      <div class="hm-songs">${SONGS.map((entry, i) => `<button type="button" data-song="${i}" aria-pressed="${i === song}">${entry.name}</button>`).join("")}</div>
      <div class="hm-row"><button type="button" class="hm-party" data-act="party" aria-pressed="${party}">${party ? "Party beenden" : "Party machen"}</button>${party && others ? '<button type="button" data-act="invite">Freunde einladen</button>' : ""}${song >= 0 ? '<button type="button" data-act="silence">Musik aus</button>' : ""}</div>
      ${getAudioSettings().musicOn && !getAudioSettings().muted ? "" : "<p>Musik ist in den Einstellungen ausgeschaltet.</p>"}`;
  }

  /** Louder close by; from other rooms mostly the bass. One record follows the other. */
  private frameMusic(dt: number): void {
    const { room } = this;
    if (room.song < 0) return;
    let time = (Date.now() - room.start) / 1000;
    if (time > songSeconds(room.song) * 2) {
      room.start += songSeconds(room.song) * 2000;
      room.song = (room.song + 1) % SONGS.length;
      time = (Date.now() - room.start) / 1000;
      this.applyRoom(this.offList());
      if (!this.el(".hm-music").hidden) this.paintMusic(true);
    }
    this.levelWait -= dt;
    if (this.levelWait <= 0) {
      this.levelWait = 0.25;
      const player = this.home.pieces.find((piece) => homeKind(piece.k)?.use === "music");
      if (!player) return this.play(-1);
      const { x, z } = this.games.active ? this.back : this.walk;
      const far = this.walk.active || this.games.active ? Math.hypot(player.x - x, player.z - z) : 6;
      const [here, there] = [roomAt(x, z)?.id, roomAt(player.x, player.z)?.id];
      recordLevel(Math.max(0.16, 0.95 - far / 26), (!this.walk.active && !this.games.active) || here === there ? 1 : here === "garden" ? 0.42 : 0.55);
    }
    if (room.party) this.scene!.frameParty(dt, time, HomeParty.ball(this.home.pieces, (piece) => this.scene!.isOn(piece)));
  }

  /** At the table: the own figure stays where it stood. */
  private playGame(piece: HomePiece): void {
    const { x, z } = this.walk;
    this.back = { x, z, yaw: Math.atan2(x - piece.x, z - piece.z) };
    this.hoop = null;
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    playSound("tap");
    this.hud.dataset.game = "true";
    this.games.open(piece, this.home.pieces.indexOf(piece), this.home.cell + piece.x * 4);
  }

  // ------------------------------------------------------------ basketball

  private readonly hard = (x: number, z: number): boolean => homeBlocked(x, z, this.home.pieces.filter((piece) => piece.k !== "korb"), 0.12);

  private startHoop(piece: HomePiece): void {
    const at = hoopOf(piece);
    this.hoop = { piece, bar: null, streak: 0, hits: 0, best: Number(localStorage.getItem("cityline-korb")) || 0, wait: 0 };
    // Two steps back if one stands right under it
    const { walk } = this;
    if (Math.hypot(walk.x - at.x, walk.z - at.z) < 2.2) {
      const spot = this.freeSpot(at.x + Math.sin(at.yaw) * 3.6, at.z + Math.cos(at.yaw) * 3.6);
      if (spot) Object.assign(walk, spot);
    }
    walk.yaw = Math.atan2(walk.x - at.x, walk.z - at.z);
    walk.pitch = 0.2;
    playSound("tap");
    this.say(coarse() ? "„Werfen“ antippen, im grünen Feld loslassen. Weggehen beendet." : "E drücken, im grünen Feld noch einmal E. Weggehen beendet.", 6);
    this.offerWait = 0;
  }

  /** In front of the chest, a little to the right. */
  private hand(): V3 {
    const { x, z, yaw } = this.walk;
    return { x: x - Math.sin(yaw) * 0.72 + Math.cos(yaw) * 0.26, y: 1.32, z: z - Math.cos(yaw) * 0.72 - Math.sin(yaw) * 0.26 };
  }

  private throwBall(): void {
    const { hoop, walk } = this;
    if (!hoop || hoop.wait > 0) return;
    if (hoop.bar === null) {
      hoop.bar = 0;
      return;
    }
    const at = hoopOf(hoop.piece);
    const from = this.hand();
    from.y = 1.95;
    const far = Math.hypot(at.x - from.x, at.z - from.z);
    const power = barPower(barAt(hoop.bar, hoop.streak), barWidth(far, hoop.streak));
    // Looking roughly at it is enough
    const off = Math.atan2(from.x - at.x, from.z - at.z) - walk.yaw;
    const aside = Math.atan2(Math.sin(off), Math.cos(off));
    const side = Math.abs(aside) < 0.16 ? 0 : -aside;
    const speed = throwSpeed(from, at, power, side + (power ? (Math.random() - 0.5) * 0.05 : 0));
    hoop.bar = null;
    hoop.wait = 1.1;
    this.flying.set("", { ball: new Ball(from, speed, at, this.hard), name: "" });
    walk.gesture("throw");
    playSfx("whoosh");
    const index = this.home.pieces.indexOf(hoop.piece);
    this.host.tell("ball", { hoop: index, ball: [from.x, from.y, from.z, speed.x, speed.y, speed.z].map((n) => Math.round(n * 1000) / 1000) });
  }

  private frameHoop(dt: number): void {
    const scene = this.scene!;
    for (const [id, one] of this.flying) {
      one.ball.step(dt);
      scene.ball(id, one.ball.pos, one.ball.time * 7);
      for (const event of one.ball.events.splice(0)) {
        if (event === "score") {
          playSfx("goal");
          if (id) this.say(`${one.name} trifft!`, 2);
        } else playSfx("land");
      }
      const mine = id === "" ? this.hoop : null;
      if (mine && one.ball.scored) this.scored(one.ball, mine);
      if (one.ball.done) {
        if (mine && !one.ball.scored) mine.streak = 0;
        this.flying.delete(id);
        scene.ball(id, null);
      }
    }
    const { hoop } = this;
    const box = this.el(".hm-throw");
    if (box.hidden !== !hoop) box.hidden = !hoop;
    if (!hoop) return scene.ball("hand", null);
    const at = hoopOf(hoop.piece);
    const far = Math.hypot(at.x - this.walk.x, at.z - this.walk.z);
    if (far > HOOP_REACH || !this.home.pieces.includes(hoop.piece) || roomAt(this.walk.x, this.walk.z)?.id !== "garden") {
      this.hoop = null;
      return;
    }
    hoop.wait = Math.max(0, hoop.wait - dt);
    if (hoop.bar !== null) hoop.bar += dt;
    scene.ball("hand", hoop.wait > 0 ? null : this.hand());
    const wide = barWidth(far, hoop.streak);
    const bar = box.querySelector<HTMLElement>(".hm-bar")!;
    bar.style.setProperty("--from", `${(SWEET - wide) * 100}%`);
    bar.style.setProperty("--wide", `${wide * 200}%`);
    bar.style.setProperty("--at", `${(hoop.bar === null ? 0 : barAt(hoop.bar, hoop.streak)) * 100}%`);
    const text = `Treffer ${hoop.hits} · Serie ${hoop.streak} · Rekord ${hoop.best}`;
    const word = box.querySelector("b")!;
    if (word.textContent !== text) word.textContent = text;
  }

  private scored(ball: Ball, hoop: NonNullable<HomeView["hoop"]>): void {
    if (this.counted === ball) return;
    this.counted = ball;
    hoop.hits += 1;
    hoop.streak += 1;
    if (hoop.streak > hoop.best) {
      hoop.best = hoop.streak;
      localStorage.setItem("cityline-korb", String(hoop.best));
    }
    // Every fifth hit in a row pays
    if (hoop.streak % 5 === 0) {
      const got = wallet.earn("trick", Math.min(10, hoop.streak));
      playSfx("achievement");
      this.say(got > 0 ? `${hoop.streak} am Stück! +${got} Taler` : `${hoop.streak} am Stück!`, 3);
    } else this.say(ball.touched ? "Drin!" : "Glatt durchs Netz!", 1.6);
  }
  private counted: Ball | null = null;

  private tapped(x: number, y: number): boolean {
    if (this.hoop) {
      this.throwBall();
      return false;
    }
    if (!this.el(".hm-music").hidden) this.paintMusic(false);
    const piece = this.scene?.pick(x, y, this.host.canvas.getBoundingClientRect(), this.home.pieces, 7);
    if (piece) this.use(piece);
    return homeKind(piece?.k ?? "")?.use === "music";
  }

  // ------------------------------------------------------------ furnishing

  private setEditing(on: boolean): void {
    if (!on) this.mixer.hide();
    const scene = this.scene;
    if (!scene || on === scene.editing || (on && !this.may)) return;
    this.sure = "";
    this.choose(null);
    this.hoop = null;
    this.paintMusic(false);
    const off = this.offList();
    if (on) {
      const { x, z, yaw } = this.walk;
      this.switching = true;
      this.walk.exit();
      this.switching = false;
      this.back = { x, z, yaw };
      const room = roomAt(x, z)?.id ?? "living";
      scene.look(room);
      // It opens where one stands
      this.tab = isOpen(roomAt(x, z)) ? "garten" : room === "garage" ? "werkstatt" : room === "bed" || room === "guest" ? "schlafen" : "wohnen";
      this.group = GROUPS.findIndex((group) => group.tabs.some(([id]) => id === this.tab));
      this.say(coarse() ? "Möbel antippen und schieben" : "Möbel ziehen · R drehen · Entf weg");
    }
    scene.setEditing(on);
    this.applyRoom(off);
    if (!on) {
      this.say("", 0);
      this.flushSave();
      this.toWalk(this.back.x, this.back.z, this.back.yaw);
    }
    this.paint();
  }
  private back = { x: 0, z: 0, yaw: 0 };

  private say(text: string, seconds = 5): void {
    this.el(".hm-say").textContent = text;
    this.noteLeft = seconds;
  }

  private remember(before = JSON.stringify(this.home)): void {
    this.past.push(before);
    if (this.past.length > 40) this.past.shift();
  }

  private changed(): void {
    this.scene?.sync(this.home);
    this.scene?.choose(this.chosen, solids(this.home));
    // The row of trophies that hangs there by itself goes as soon as the first one is put up by hand
    const own = this.home.pieces.some((piece) => piece.k === "t_wild");
    if (own !== this.ownRow) {
      this.ownRow = own;
      this.scene?.decorate(this.honours, this.home);
    }
    this.dirty = true;
    this.saveAt = performance.now() + 500;
    this.paint();
  }

  private ownRow: boolean | null = null;

  private flushSave(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.host.save(structuredClone(this.home));
  }

  private choose(piece: HomePiece | null): void {
    if (piece !== this.chosen && this.mixing?.what === "piece") this.mixer.hide();
    this.chosen = piece;
    this.scene?.choose(piece, solids(this.home));
    this.paint();
  }

  private add(kind: HomeKind): void {
    if (this.home.pieces.length >= PIECES_MAX) return void this.say("Mehr passt nicht ins Haus. Räum erst etwas weg.");
    if (kind.price > 0 && !wallet.owns(`h_${kind.id}`)) {
      if (this.sure !== kind.id) {
        this.sure = kind.id;
        if (wallet.coins < kind.price) this.say(`Dafür fehlen dir noch ${(kind.price - wallet.coins).toLocaleString("de-DE")} Taler. Die gibt es für Tricks und Fahrten.`);
        return this.paint();
      }
      this.sure = "";
      if (wallet.buy(`h_${kind.id}`) !== "ok") return void playSfx("reject");
      playSfx("cash");
    }
    this.sure = "";
    const o = this.scene!.orbit;
    const like = this.home.pieces.filter((piece) => piece.k === kind.id).at(-1);
    const shown = new Set(this.home.pieces.filter((piece) => piece.k === kind.id).map((piece) => piece.n ?? 0));
    const choices = choicesFor(kind.id, this.honours);
    const next = choices.find((n) => !shown.has(n)) ?? choices[0];
    const spot = this.roomFor({ k: kind.id, x: snapHome(o.x), z: snapHome(o.z), r: like?.r ?? 0, c: like?.c ?? 0, ...(kind.id === "station" && this.mine && (wallet.station?.level ?? 1) > 1 ? { n: wallet.station!.level - 1 } : next ? { n: next } : {}) });
    if (!spot) return void (playSfx("reject"), this.say("Dafür ist kein Platz mehr frei."));
    this.remember();
    this.home.pieces.push(spot);
    this.chosen = spot;
    // Never put down out of sight
    if (Math.hypot(spot.x - o.x, spot.z - o.z) > o.far * 0.3) { o.x = spot.x; o.z = spot.z; }
    playSound("buildWood", 0.7);
    this.changed();
  }

  /** The next step of garage or annex. Bought once, it can be built in each of the own houses. */
  private extend(id: string): void {
    const step = STEPS.find((entry) => `u_${entry.h}${entry.step}` === id);
    if (!step || (this.home[step.h] ?? 0) !== step.step - 1) return;
    const price = shopItem(id)!.price;
    if (this.sure !== id) {
      this.sure = id;
      if (!wallet.owns(id) && wallet.coins < price) this.say(`Dafür fehlen dir noch ${(price - wallet.coins).toLocaleString("de-DE")} Taler. Die gibt es für Tricks und Fahrten.`);
      return this.paint();
    }
    this.sure = "";
    if (!wallet.owns(id) && wallet.buy(id) !== "ok") return void (playSfx("reject"), this.paint());
    this.remember();
    if (step.h === "annex") buildAnnex(this.home);
    else this.home.garage = step.step;
    playSfx("cash");
    playSound("buildWood", 0.8);
    this.scene?.look(step.h === "garage" ? "garage" : step.step > 1 ? "den" : "annex");
    this.place.learn(solids(this.home));
    this.say(`${step.name} ist fertig.`);
    this.changed();
  }

  private roomFor(piece: HomePiece): HomePiece | null {
    if (homeKind(piece.k)!.area === "wall") return hangAt(piece, solids(this.home));
    let best: HomePiece | null = null;
    let near = Infinity;
    const up = isUp(piece.x);
    for (let r = 0; r < 4; r += 1) for (let x = up ? UP - 9 : -14.75; x < (up ? UP + 3 : 15); x += HOME_STEP * 2) for (let z = -24.75; z < 10; z += HOME_STEP * 2) {
      const d = Math.hypot(x - piece.x, z - piece.z) + r * 1.5;
      if (d >= near) continue;
      const here = { ...piece, x: snapHome(x), z: snapHome(z), r: (piece.r + r) % 4 };
      if (!homeProblem(here, solids(this.home))) { best = here; near = d; }
    }
    return best;
  }

  /** The next record or picture in the same frame. */
  private other(): void {
    const piece = this.chosen;
    const choices = piece ? choicesFor(piece.k, this.honours) : [];
    if (!piece || choices.length < 2) return;
    this.remember();
    const next = choices[(choices.indexOf(piece.n ?? 0) + 1) % choices.length]!;
    if (next) piece.n = next;
    else delete piece.n;
    playSound("tab");
    this.changed();
  }

  private turn(): void {
    const piece = this.chosen;
    if (!piece) return;
    if (homeKind(piece.k)!.area === "wall") return this.other();
    const before = JSON.stringify(this.home);
    const others = solids(this.home).filter((other) => other !== piece);
    // Moves aside a little when it gets stuck
    for (const step of [0, 1, 2, 3, 4]) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
      const next = { ...piece, r: (piece.r + 1) % 4, x: snapHome(piece.x + dx * step * HOME_STEP), z: snapHome(piece.z + dz * step * HOME_STEP) };
      if (homeProblem(next, others)) continue;
      this.remember(before);
      Object.assign(piece, next);
      playSound("tab");
      return this.changed();
    }
    playSfx("reject");
    this.say("Zum Drehen ist hier zu wenig Platz.");
  }

  private away(): void {
    if (!this.chosen) return;
    this.remember();
    this.home.pieces = this.home.pieces.filter((piece) => piece !== this.chosen);
    this.chosen = null;
    playSound("close");
    this.changed();
  }

  private undo(): void {
    const last = this.past.pop();
    if (!last) return;
    this.home = JSON.parse(last) as Home;
    this.chosen = null;
    this.changed();
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const { act, tab, group, paints, step, piece, paint, wall, paper, floor, friend, song, mixer, craft } = button.dataset;
    if (act === "edit") this.setEditing(!this.editing);
    else if (act === "out") this.exit();
    else if (act === "let") this.letIn();
    else if (act === "later") { this.guest = null; this.paintGuest(); }
    else if (act === "shut") this.paintMusic(false);
    else if (act === "party") this.setParty(!this.room.party);
    else if (act === "silence") this.play(-1);
    else if (act === "invite") {
      this.host.tell("party");
      this.say("Einladung ist raus.");
      button.hidden = true;
    } else if (song) this.play(Number(song));
    else if (friend) this.trust(friend);
    else if (act === "turn") this.turn();
    else if (act === "other") this.other();
    else if (act === "curtain") {
      this.remember();
      if (this.home.curtain) delete this.home.curtain;
      else this.home.curtain = 1;
      this.changed();
    } else if (act === "away") this.away();
    else if (act === "undo") this.undo();
    else if (group) {
      this.group = Number(group);
      if (this.group >= 0) this.tab = this.tabsOf(this.group)[0]![0];
      this.sure = "";
      this.paint();
    } else if (paints) {
      this.paints = paints as typeof this.paints;
      this.paint();
    }
    else if (tab) {
      this.tab = tab as typeof this.tab;
      this.sure = "";
      this.el(".hm-list").scrollLeft = 0;
      this.paint();
    } else if (step) this.extend(step);
    else if (piece) this.add(homeKind(piece)!);
    else if (act === "closebox") this.showBox(null);
    else if (act === "take" || act === "up") this.useStation(act);
    else if (craft) this.make(craft);
    else if (mixer) this.openMixer(mixer as "piece" | "wall" | "floor");
    else if (paint && this.chosen) {
      this.remember();
      this.chosen.c = Number(paint);
      this.changed();
    } else if (act === "heart") this.host.heart(this.home.cell, true);
    else if (paper) {
      this.remember();
      if (Number(paper)) this.home.paper = Number(paper);
      else delete this.home.paper;
      this.changed();
    } else if (wall || floor) {
      this.remember();
      if (wall) this.home.wall = Number(wall);
      if (floor) {
        this.home.floor = Number(floor);
        delete this.home.tint;
      }
      this.changed();
    }
    button.blur();
  }

  /** The mixer, for the chosen thing, the walls or the floor. */
  private mixing: { what: "piece" | "wall" | "floor"; before: string } | null = null;
  private openMixer(what: "piece" | "wall" | "floor"): void {
    if (!this.mixer.root.hidden && this.mixing?.what === what) return this.mixer.hide();
    const piece = this.chosen;
    if (what === "piece" && !piece) return;
    this.mixing = { what, before: JSON.stringify(this.home) };
    this.mixer.show(what === "piece" ? paintOf(piece!.c) : what === "wall" ? paintOf(this.home.wall, HOME_WALLS) : this.home.tint ?? parseInt(FLOOR_LOOK[this.home.floor]!.slice(1), 16));
  }
  private mixed(hex: number, stays: boolean): void {
    const { mixing } = this;
    if (!mixing) return;
    if (mixing.what === "piece") {
      if (!this.chosen) return;
      this.chosen.c = freePaint(hex);
    } else if (mixing.what === "wall") this.home.wall = freePaint(hex);
    else this.home.tint = hex;
    if (!stays) {
      // Once per picture is enough while the finger moves
      if (!this.mixFrame) this.mixFrame = requestAnimationFrame(() => { this.mixFrame = 0; this.scene?.sync(this.home); });
      return;
    }
    if (JSON.stringify(this.home) === mixing.before) return;
    this.remember(mixing.before);
    this.changed();
    mixing.before = JSON.stringify(this.home);
  }
  private mixFrame = 0;
  private readonly mixer = new ColourMixer({
    show: (hex) => this.mixed(hex, false),
    pick: (hex) => this.mixed(hex, true),
    palettes: () => this.home.palettes ?? [],
    keep: (palettes) => {
      if (palettes.length) this.home.palettes = palettes;
      else delete this.home.palettes;
      this.changed();
      if (this.mixing) this.mixing.before = JSON.stringify(this.home);
    },
    closed: () => { this.mixing = null; },
  });

  /** Friends who may furnish here too. */
  private trust(name: string): void {
    const { helpers } = this.home;
    if (helpers.includes(name)) this.home.helpers = helpers.filter((one) => one !== name);
    else if (helpers.length < HELPERS_MAX) this.home.helpers = [...helpers, name];
    else return void this.say(`Mehr als ${HELPERS_MAX} Freunde gehen nicht.`);
    playSound("tab");
    this.changed();
  }

  private listKey = "";
  private group = 0;
  private paints: (typeof PAINTS)[number][0] = "wand";
  private tabsOf(group: number): readonly [Tab, string][] {
    return GROUPS[group]!.tabs.filter(([id]) => this.mine || (id !== "freunde" && id !== "ausbau"));
  }
  private paint(): void {
    const edit = this.editing;
    this.hud.dataset.edit = String(edit);
    const count = this.home.pieces.length;
    this.el(".hm-plate span").textContent = edit ? `${count} von ${PIECES_MAX} Sachen` : this.mine ? "" : this.may ? "Du darfst mit einrichten" : "Zu Besuch";
    const tools = this.el(".hm-tools");
    const piece = this.chosen;
    tools.hidden = !edit || !piece;
    if (piece) {
      const hangs = homeKind(piece.k)!.area === "wall";
      tools.querySelector("b")!.textContent = (hangs && plateOf(piece, this.honours)?.title) || homeKind(piece.k)!.name;
      this.el("[data-act=turn]").hidden = hangs;
      this.el("[data-act=other]").hidden = !hangs || choicesFor(piece.k, this.honours).length < 2;
      const paints = tools.querySelector(".hm-paints")!;
      paints.innerHTML = hasPaint(piece.k) ? PIECE_PAINTS.map((_, i) => `<button type="button" data-paint="${i}" aria-label="Farbe ${i + 1}" aria-pressed="${i === piece.c}" style="--c:${paintHex(i)}"></button>`).join("") + mixButton("piece", piece.c >= PIECE_PAINTS.length ? paintOf(piece.c) : null) : "";
    }
    if (!edit) return void (this.listKey = "");
    this.el<HTMLButtonElement>(".hm-undo").disabled = this.past.length === 0;
    this.el(".hm-coins").innerHTML = taler(wallet.coins);
    const open = GROUPS[this.group];
    const row = this.el(".hm-tabs");
    const tabs = open
      ? `<button type="button" class="hm-back" data-group="-1" aria-label="Alle Gruppen">‹<span> ${open.name}</span></button>${this.tabsOf(this.group).map(([id, name]) => `<button type="button" data-tab="${id}" aria-pressed="${id === this.tab}">${name}</button>`).join("")}`
      : GROUPS.map(({ name }, i) => `<button type="button" class="hm-group" data-group="${i}">${name}</button>`).join("");
    if (row.dataset.html !== tabs) {
      row.dataset.html = tabs;
      row.innerHTML = tabs;
    }
    this.el(".hm-list").hidden = !open;
    const kinds = PIECES.filter((kind) => kind.group === this.tab);
    const key = `${this.tab}|${this.paints}|${this.sure}|${this.tab === "ausbau" ? `${this.home.annex}${this.home.garage}|${wallet.coins}|${this.mine}` : this.tab === "farben" ? `${this.home.wall}${this.home.floor}|${this.home.paper}|${this.home.tint}|${this.home.curtain}` : this.tab === "freunde" ? `${this.home.helpers}|${this.host.friends()}` : kinds.map((kind) => (wallet.owns(`h_${kind.id}`) ? 1 : wallet.coins >= kind.price ? 2 : 3)).join("")}`;
    if (key === this.listKey) return;
    this.listKey = key;
    const list = this.el(".hm-list");
    if (this.tab === "freunde") {
      const names = [...new Set([...this.home.helpers, ...this.host.friends()])];
      list.innerHTML = names.length ? `<div class="hm-colours"><b>Darf mit einrichten</b><div></div></div>` : "<p>Sobald Freunde in der Stadt sind, kannst du hier auswählen, wer mit einrichten darf.</p>";
      for (const name of names) {
        const button = document.createElement("button");
        const on = this.home.helpers.includes(name);
        Object.assign(button, { type: "button", className: "word", textContent: on ? `${name} ✓` : name });
        button.dataset.friend = name;
        button.setAttribute("aria-pressed", String(on));
        list.querySelector("div div")!.append(button);
      }
      return;
    }
    if (this.tab === "ausbau") {
      list.innerHTML = STEPS.map(({ h, step, name, text }) => {
        const id = `u_${h}${step}`;
        const now = this.home[h] ?? 0;
        const got = wallet.owns(id);
        const price = shopItem(id)!.price;
        const tag = now >= step ? "Fertig ✓" : now < step - 1 ? "Erst den Schritt davor" : this.sure === id ? (got ? "Bauen?" : "Kaufen?") : got ? "Gehört dir" : taler(price);
        return `<button type="button" class="hm-step${this.sure === id ? " sure" : ""}" data-step="${id}" ${now === step - 1 ? "" : "disabled"}><b>${name}</b><span>${text}</span><i>${tag}</i></button>`;
      }).join("");
      return;
    }
    if (this.tab === "farben") {
      const row = {
        wand: () => `${HOME_WALLS.map((hex, i) => `<button type="button" data-wall="${i}" aria-label="Wandfarbe ${i + 1}" aria-pressed="${i === this.home.wall}" style="--c:#${hex.toString(16).padStart(6, "0")}"></button>`).join("") + mixButton("wall", this.home.wall >= HOME_WALLS.length ? paintOf(this.home.wall, HOME_WALLS) : null)}`,
        muster: () => `${HOME_PAPERS.map((name, i) => `<button type="button" class="word" data-paper="${i}" aria-pressed="${i === (this.home.paper ?? 0)}" style="--c:#8a6f5c">${name}</button>`).join("")}`,
        boden: () => `${HOME_FLOORS.map((name, i) => `<button type="button" class="word" data-floor="${i}" aria-pressed="${i === this.home.floor}" style="--c:${FLOOR_LOOK[i]}">${name}</button>`).join("") + mixButton("floor", this.home.tint ?? null)}`,
        fenster: () => `<button type="button" class="word" data-act="curtain" aria-pressed="${!!this.home.curtain}" style="--c:${this.home.curtain ? "#d9482c" : "#2f7f7f"}">${this.home.curtain ? "Vorhänge zu" : "Vorhänge offen"}</button>`,
      }[this.paints]();
      list.innerHTML = `<div class="hm-colours"><nav>${PAINTS.map(([id, name]) => `<button type="button" data-paints="${id}" aria-pressed="${id === this.paints}">${name}</button>`).join("")}</nav><div>${row}</div></div>`;
      return;
    }
    this.pictures ??= new HomePictures(this.host.renderer);
    list.innerHTML = kinds.map((kind) => {
      const got = kind.price === 0 || wallet.owns(`h_${kind.id}`);
      const sure = this.sure === kind.id;
      const poor = !got && wallet.coins < kind.price;
      const tag = got ? "" : sure && !poor ? "Kaufen?" : taler(kind.price);
      return `<button type="button" class="hm-card${sure && !poor ? " sure" : ""}${poor ? " poor" : ""}" data-piece="${kind.id}"><img src="${this.pictures!.of(kind.id)}" alt="" draggable="false"><span>${kind.name}</span><i>${tag}</i></button>`;
    }).join("");
  }

  // ------------------------------------------------------------ friends

  friend(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    if (!this.known.has(pose.playerId)) {
      // Somebody came in: they should hear and see the same
      this.known.add(pose.playerId);
      if (this.room.at > 0) this.greetAt = performance.now() + 600 + Math.random() * 900;
    }
    this.friendAt(pose, avatar);
  }
  private friendAt(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    const [x, y] = this.scene?.shown(pose.x, pose.y) ?? [pose.x, pose.y];
    this.peers?.set({ ...pose, x, y, gear: pose.gear === "skate" ? "skate" : "walk", trick: pose.trick.split("@")[1] ? `@${pose.trick.split("@")[1]}` : "" }, avatar);
  }
  friendGone(id: string): void { this.known.delete(id); this.games.gone(id); this.peers?.remove(id); }
  /** The own figure for the others, null while it is not on its feet. */
  get figure(): { x: number; y: number; z: number; yaw: number; trick: string; gear?: "skate" } | null {
    if (this.skate.active) return { ...this.skate.pose, gear: "skate", trick: `${HOME_TAG}${this.home.cell}` };
    return this.walk.active ? { x: this.walk.x, y: this.walk.seat?.y ?? this.walk.y - EYE, z: this.walk.z, yaw: this.walk.facing, trick: `${HOME_TAG}${this.home.cell}${this.walk.move.trick}` }
      : this.games.active ? { x: this.back.x, y: 0, z: this.back.z, yaw: this.back.yaw + Math.PI, trick: `${HOME_TAG}${this.home.cell}` } : null;
  }

  // ------------------------------------------------------------ frame

  frame(dt: number): void {
    const scene = this.scene;
    if (!scene) return;
    scene.setNight(this.host.night());
    if (this.walk.active) {
      this.walk.update(dt);
      if (!this.active) return;
      this.lookForOffer(dt);
      const wet = inPool(this.walk.x, this.walk.z);
      if (wet !== this.wet) {
        this.wet = wet;
        if (wet) playSfx("splash");
      }
    }
    if (this.skate.active) this.skate.step(dt);
    if (this.box) {
      // Walked away, or another coin is in it
      if (Math.hypot(this.box.x - this.walk.x, this.box.z - this.walk.z) > 3.6 || this.editing) this.showBox(null);
      else if (homeKind(this.box.k)!.use === "taler" && performance.now() > this.boxAt) {
        this.boxAt = performance.now() + 20_000;
        this.showBox(this.box);
      }
    }
    if (this.guest && (this.guest.left -= dt) <= 0) {
      this.guest = null;
      this.paintGuest();
    }
    if (this.greetAt && performance.now() > this.greetAt) {
      this.greetAt = 0;
      this.sendRoom();
    }
    if (this.games.active) {
      if (this.home.pieces.includes(this.games.piece)) this.games.frame(dt);
      else this.games.close();
    }
    this.frameFolks(dt);
    this.frameMusic(dt);
    this.frameHoop(dt);
    if (this.peers) {
      this.peers.eye.copy(this.scene!.camera.position);
      this.peers.update();
    }
    if (this.noteLeft > 0) {
      this.noteLeft -= dt;
      if (this.noteLeft <= 0) this.el(".hm-say").textContent = "";
    }
    if (this.dirty && performance.now() > this.saveAt && !this.drag) this.flushSave();
    scene.update(dt, this.host.canvas.clientWidth, this.host.canvas.clientHeight);
    scene.render(this.host.around(scene));
  }

  exit(): void {
    if (!this.active) return;
    this.close();
    this.host.left();
  }

  private close(): void {
    this.flushSave();
    this.active = false;
    this.greetAt = 0;
    playRecord(-1, 0);
    if (this.games.active) this.games.close(true);
    delete this.hud.dataset.game;
    this.flying.clear();
    this.skate.stop(false);
    this.showBox(null);
    this.mixer.hide();
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    for (const stop of this.off.splice(0)) stop();
    this.stopWallet?.();
    this.fingers.clear();
    this.drag = null;
    this.chosen = null;
    this.hud.hidden = true;
    this.peers?.keep(new Set());
    this.peers = null;
    this.host.hush();
    this.folks?.dispose();
    this.folks = null;
    for (const pet of this.pets.splice(0)) pet.dispose();
    this.scene?.dispose();
    this.scene = null;
  }

  /** Dragging furniture and the view while looking from above. */
  private listen(): void {
    const on = (target: EventTarget, type: string, fn: (event: any) => void): void => {
      const options = { capture: true, passive: false };
      const guarded = (event: Event): void => { if (this.editing) fn(event); };
      target.addEventListener(type, guarded, options);
      this.off.push(() => target.removeEventListener(type, guarded, options));
    };
    // With the mouse caught in the view, the button is out of reach
    const furnish = (event: KeyboardEvent): void => {
      if (event.code !== "KeyB" || event.repeat || event.ctrlKey || event.metaKey || !this.may || this.games.active || this.skate.active) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.setEditing(!this.editing);
    };
    window.addEventListener("keydown", furnish, true);
    this.off.push(() => window.removeEventListener("keydown", furnish, true));
    const canvas = this.host.canvas;
    const rect = (): DOMRect => canvas.getBoundingClientRect();
    on(canvas, "contextmenu", (event: Event) => event.preventDefault());
    on(canvas, "pointerdown", (event: PointerEvent) => {
      event.stopImmediatePropagation();
      this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, button: event.button });
      this.pinch = null;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
      if (this.fingers.size > 1) {
        this.moved = 99;
        return this.drop();
      }
      this.moved = 0;
      if (event.button !== 0) return;
      const scene = this.scene!;
      const piece = scene.pick(event.clientX, event.clientY, rect(), this.home.pieces);
      const spot = piece && scene.floorAt(event.clientX, event.clientY, rect());
      if (!piece || !spot) return;
      this.drag = { piece, dx: piece.x - spot.x, dz: piece.z - spot.z, from: { x: piece.x, z: piece.z }, before: JSON.stringify(this.home) };
      if (piece !== this.chosen) this.choose(piece);
    });
    on(canvas, "pointermove", (event: PointerEvent) => {
      event.stopImmediatePropagation();
      const finger = this.fingers.get(event.pointerId);
      const scene = this.scene;
      if (!finger || !scene) return;
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
      finger.x = event.clientX;
      finger.y = event.clientY;
      this.moved += Math.hypot(dx, dy);
      if (this.fingers.size > 1) {
        const [a, b] = [...this.fingers.values()];
        const now = { apart: Math.hypot(a!.x - b!.x, a!.y - b!.y), turn: Math.atan2(b!.y - a!.y, b!.x - a!.x) };
        if (this.pinch) {
          const turn = now.turn - this.pinch.turn;
          scene.steer(0, 0, this.pinch.apart / Math.max(1, now.apart), Math.atan2(Math.sin(turn), Math.cos(turn)));
          this.pan(dx / 2, dy / 2);
        }
        this.pinch = now;
      } else if (this.drag) {
        if (this.moved < 6) return;
        const spot = scene.floorAt(event.clientX, event.clientY, rect());
        if (!spot) return;
        const { piece } = this.drag;
        const [x, z] = [snapHome(spot.x + this.drag.dx), snapHome(spot.z + this.drag.dz)];
        const hung = homeKind(piece.k)!.area === "wall" ? hangAt({ ...piece, x, z }, solids(this.home).filter((other) => other !== piece)) : { x, z, r: piece.r };
        if (!hung || (hung.x === piece.x && hung.z === piece.z && hung.r === piece.r)) return;
        piece.x = hung.x;
        piece.z = hung.z;
        piece.r = hung.r;
        scene.sync(this.home);
        scene.choose(piece, solids(this.home));
      } else if (finger.button === 2 || finger.button === 1) scene.steer(0, 0, 1, -dx * 0.006, dy * 0.005);
      else this.pan(dx, dy);
    });
    const up = (event: PointerEvent): void => {
      if (!this.fingers.delete(event.pointerId)) return;
      event.stopImmediatePropagation();
      this.pinch = null;
      if (this.drag) this.drop();
      else if (event.type === "pointerup" && this.moved < 8 && this.chosen) this.choose(null);
    };
    on(window, "pointerup", up);
    on(window, "pointercancel", up);
    on(canvas, "wheel", (event: WheelEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.scene?.steer(0, 0, event.deltaY > 0 ? 1.12 : 0.89);
    });
    on(window, "keydown", (event: KeyboardEvent) => {
      const { code } = event;
      const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] } as Record<string, [number, number]>)[code];
      if (code === "KeyZ" && (event.ctrlKey || event.metaKey)) this.undo();
      else if (event.ctrlKey || event.metaKey || event.altKey) return;
      else if (code === "KeyR") this.turn();
      else if (code === "Delete" || code === "Backspace") this.away();
      else if (code === "Escape") {
        if (this.chosen) this.choose(null);
        else this.setEditing(false);
      } else if (move) this.scene?.steer(move[0] * 0.9, move[1] * 0.9);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }

  private pan(dx: number, dy: number): void {
    const scene = this.scene!;
    const k = (2 * scene.orbit.far * Math.tan((scene.camera.fov * Math.PI) / 360)) / Math.max(1, this.host.canvas.clientHeight);
    scene.steer(-dx * k, (-dy * k) / Math.sin(scene.orbit.tilt));
  }

  /** Let go: stays, or jumps back where it does not fit. */
  private drop(): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    const { piece, from, before } = drag;
    if (piece.x === from.x && piece.z === from.z) return;
    const why = homeProblem(piece, solids(this.home));
    if (why) {
      Object.assign(piece, from);
      playSfx("reject");
      this.say(`${why}.`);
      this.scene?.sync(this.home);
      this.scene?.choose(piece, solids(this.home));
      return;
    }
    this.remember(before);
    playSound("buildWood", 0.5);
    this.changed();
  }
}
